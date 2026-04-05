from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext
from bson import ObjectId

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Auth setup
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Helper functions
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    
    return user

# Models
class UserRegister(BaseModel):
    username: str
    email: str
    password: str
    role: str = "technician"  # admin, technician, manager
    staff_name: Optional[str] = None
    staff_phone: Optional[str] = None
    staff_skill: Optional[str] = None

class UserLogin(BaseModel):
    email: str
    password: str

class StaffCreate(BaseModel):
    name: str
    phone_number: str
    skill: str

class CustomerCreate(BaseModel):
    name: str
    phone_number: str
    location: str
    site_type: str

class JobCreate(BaseModel):
    customer_phone: str
    customer_name: str
    location: str
    site_type: str
    work_type: str
    complaint: str
    photo: Optional[str] = None
    assigned_staff_id: Optional[str] = None
    priority: str = "medium"
    scheduled_date: str
    preferred_time: Optional[str] = None

# Inventory Models - defined here so JobUpdate can reference them
class InventoryUsage(BaseModel):
    barcode: str
    quantity_used: int

class JobUpdate(BaseModel):
    status: Optional[str] = None
    visit_notes: Optional[str] = None
    expense: Optional[float] = None
    assigned_staff_id: Optional[str] = None
    scanned_barcodes: Optional[list] = None
    item_photos: Optional[list] = None
    payment_collected: Optional[bool] = None
    payment_amount: Optional[float] = None
    payment_method: Optional[str] = None
    payment_reference: Optional[str] = None
    payment_remarks: Optional[str] = None
    inventory_usage: Optional[List[InventoryUsage]] = None  # List of inventory items used

class AttendanceCheckIn(BaseModel):
    staff_id: str
    latitude: float
    longitude: float
    photo: str
    remarks: Optional[str] = None

# More Inventory Models
class InventoryItemCreate(BaseModel):
    attendance_id: str
    latitude: float
    longitude: float
    photo: str
    remarks: Optional[str] = None

class InvoiceCreate(BaseModel):
    job_id: str
    invoice_amount: float
    expense: float
    material_amount: float
    collected_amount: float
    payment_mode: str
    payment_id: Optional[str] = None

# Inventory Models (more details)
class InventoryItemCreate(BaseModel):
    status: Optional[str] = None
    visit_notes: Optional[str] = None
    expense: Optional[float] = None
    assigned_staff_id: Optional[str] = None
    scanned_barcodes: Optional[list] = None
    item_photos: Optional[list] = None
    payment_collected: Optional[bool] = None
    payment_amount: Optional[float] = None
    payment_method: Optional[str] = None
    payment_reference: Optional[str] = None
    payment_remarks: Optional[str] = None
    inventory_usage: Optional[List[InventoryUsage]] = None

class InventoryItemCreate(BaseModel):
    barcode: Optional[str] = None
    item_name: Optional[str] = None
    category: Optional[str] = None
    brand: Optional[str] = None
    unit_type: Optional[str] = None
    purchase_price: Optional[float] = None
    selling_price: Optional[float] = None
    minimum_stock_level: Optional[int] = None
    item_photo: Optional[str] = None
    remarks: Optional[str] = None
    status: Optional[str] = None

class StockAdjustment(BaseModel):
    inventory_item_id: str
    quantity_change: int  # positive for addition, negative for reduction
    remarks: str

# Auth Routes
@api_router.post("/auth/register")
async def register(user_data: UserRegister, current_user: dict = Depends(get_current_user)):
    # Only admins can create new users
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admins can create new users")
    
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create staff if technician
    staff_id = None
    if user_data.role == "technician" and user_data.staff_name:
        staff = {
            "name": user_data.staff_name,
            "phone_number": user_data.staff_phone or "",
            "skill": user_data.staff_skill or "",
            "created_at": datetime.utcnow()
        }
        result = await db.staff.insert_one(staff)
        staff_id = str(result.inserted_id)
    
    # Create user
    user = {
        "username": user_data.username,
        "email": user_data.email,
        "password_hash": get_password_hash(user_data.password),
        "role": user_data.role,
        "staff_id": staff_id,
        "status": "active",
        "created_at": datetime.utcnow()
    }
    
    result = await db.users.insert_one(user)
    user_id = str(result.inserted_id)
    
    return {
        "message": "User created successfully",
        "user": {
            "id": user_id,
            "username": user_data.username,
            "email": user_data.email,
            "role": user_data.role,
            "staff_id": staff_id
        }
    }
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "username": user_data.username,
            "email": user_data.email,
            "role": user_data.role,
            "staff_id": staff_id
        }
    }

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    
    if user.get("status") != "active":
        raise HTTPException(status_code=403, detail="Account is inactive")
    
    user_id = str(user["_id"])
    access_token = create_access_token({"sub": user_id})
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "username": user["username"],
            "email": user["email"],
            "role": user["role"],
            "staff_id": user.get("staff_id")
        }
    }

@api_router.get("/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return {
        "id": str(current_user["_id"]),
        "username": current_user["username"],
        "email": current_user["email"],
        "role": current_user["role"],
        "staff_id": current_user.get("staff_id")
    }

# Staff Routes
@api_router.get("/staff")
async def get_staff(current_user: dict = Depends(get_current_user)):
    staff_list = await db.staff.find().to_list(1000)
    return [{"id": str(s["_id"]), **{k: v for k, v in s.items() if k != "_id"}} for s in staff_list]

@api_router.post("/staff")
async def create_staff(staff_data: StaffCreate, current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["admin"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    staff = {
        "name": staff_data.name,
        "phone_number": staff_data.phone_number,
        "skill": staff_data.skill,
        "created_at": datetime.utcnow()
    }
    
    result = await db.staff.insert_one(staff)
    staff["id"] = str(result.inserted_id)
    return staff

# Customer Routes
@api_router.get("/customers")
async def get_customers(current_user: dict = Depends(get_current_user)):
    customers = await db.customers.find().to_list(1000)
    return [{"id": str(c["_id"]), **{k: v for k, v in c.items() if k != "_id"}} for c in customers]

@api_router.get("/customers/search")
async def search_customer(phone: str, current_user: dict = Depends(get_current_user)):
    customer = await db.customers.find_one({"phone_number": phone})
    if customer:
        return {"id": str(customer["_id"]), **{k: v for k, v in customer.items() if k != "_id"}}
    return None

# Job Routes
@api_router.get("/jobs")
async def get_jobs(current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] == "technician" and current_user.get("staff_id"):
        query["assigned_staff_id"] = current_user["staff_id"]
    
    jobs = await db.jobs.find(query).sort("created_at", -1).to_list(1000)
    return [{"id": str(j["_id"]), **{k: v for k, v in j.items() if k != "_id"}} for j in jobs]

@api_router.post("/jobs")
async def create_job(job_data: JobCreate, current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["admin"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Check/create customer
    customer = await db.customers.find_one({"phone_number": job_data.customer_phone})
    
    if customer:
        # Update existing customer
        await db.customers.update_one(
            {"_id": customer["_id"]},
            {
                "$set": {"latest_request_date": datetime.utcnow()},
                "$inc": {"total_jobs": 1}
            }
        )
        customer_id = str(customer["_id"])
    else:
        # Create new customer
        customer_count = await db.customers.count_documents({})
        new_customer = {
            "customer_id": f"CUST-{customer_count + 1:04d}",
            "name": job_data.customer_name,
            "phone_number": job_data.customer_phone,
            "location": job_data.location,
            "site_type": job_data.site_type,
            "first_request_date": datetime.utcnow(),
            "latest_request_date": datetime.utcnow(),
            "total_jobs": 1
        }
        result = await db.customers.insert_one(new_customer)
        customer_id = str(result.inserted_id)
    
    # Generate Job ID
    today = datetime.utcnow().strftime("%Y%m%d")
    job_count_today = await db.jobs.count_documents({"job_id": {"$regex": f"^JOB-{today}"}})
    job_id = f"JOB-{today}-{job_count_today + 1:03d}"
    
    # Create job
    job = {
        "job_id": job_id,
        "customer_id": customer_id,
        "customer_name": job_data.customer_name,
        "phone_number": job_data.customer_phone,
        "location": job_data.location,
        "site_type": job_data.site_type,
        "work_type": job_data.work_type,
        "complaint": job_data.complaint,
        "photo": job_data.photo,
        "assigned_staff_id": job_data.assigned_staff_id,
        "priority": job_data.priority,
        "scheduled_date": job_data.scheduled_date,
        "preferred_time": job_data.preferred_time,
        "service_request_date": datetime.utcnow().isoformat(),
        "status": "pending",
        "created_at": datetime.utcnow()
    }
    
    result = await db.jobs.insert_one(job)
    
    # Create a clean response without MongoDB-specific objects
    response_job = {
        "id": str(result.inserted_id),
        "job_id": job["job_id"],
        "customer_id": job["customer_id"],
        "customer_name": job["customer_name"],
        "phone_number": job["phone_number"],
        "location": job["location"],
        "site_type": job["site_type"],
        "work_type": job["work_type"],
        "complaint": job["complaint"],
        "photo": job["photo"],
        "assigned_staff_id": job["assigned_staff_id"],
        "priority": job["priority"],
        "scheduled_date": job["scheduled_date"],
        "preferred_time": job["preferred_time"],
        "service_request_date": job["service_request_date"],
        "status": job["status"],
        "created_at": job["created_at"].isoformat()
    }
    
    return response_job

@api_router.get("/jobs/{job_id}")
async def get_job(job_id: str, current_user: dict = Depends(get_current_user)):
    job = await db.jobs.find_one({"_id": ObjectId(job_id)})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    return {"id": str(job["_id"]), **{k: v for k, v in job.items() if k != "_id"}}

@api_router.put("/jobs/{job_id}")
async def update_job(job_id: str, update_data: JobUpdate, current_user: dict = Depends(get_current_user)):
    job = await db.jobs.find_one({"_id": ObjectId(job_id)})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    update_fields = {}
    if update_data.status:
        update_fields["status"] = update_data.status
    if update_data.assigned_staff_id:
        update_fields["assigned_staff_id"] = update_data.assigned_staff_id
    
    if update_fields:
        await db.jobs.update_one({"_id": ObjectId(job_id)}, {"$set": update_fields})
    
    # Create daily update log
    if update_data.status or update_data.visit_notes or update_data.expense or update_data.payment_collected:
        staff = await db.staff.find_one({"_id": ObjectId(current_user.get("staff_id", ""))}) if current_user.get("staff_id") else None
        
        daily_update = {
            "job_id": job["job_id"],
            "assigned_staff_id": current_user.get("staff_id"),
            "staff_name": staff["name"] if staff else current_user["username"],
            "work_type": job["work_type"],
            "status": update_data.status or job["status"],
            "visit_notes": update_data.visit_notes or "",
            "expense": update_data.expense or 0,
            "scanned_barcodes": update_data.scanned_barcodes or [],
            "item_photos": update_data.item_photos or [],
            "payment_collected": update_data.payment_collected or False,
            "payment_amount": update_data.payment_amount or 0,
            "payment_method": update_data.payment_method or "",
            "payment_reference": update_data.payment_reference or "",
            "payment_remarks": update_data.payment_remarks or "",
            "payment_date": datetime.utcnow() if update_data.payment_collected else None,
            "update_time": datetime.utcnow()
        }
        await db.daily_updates.insert_one(daily_update)
    
    # Handle inventory usage
    if update_data.inventory_usage and len(update_data.inventory_usage) > 0:
        staff = await db.staff.find_one({"_id": ObjectId(current_user.get("staff_id", ""))}) if current_user.get("staff_id") else None
        staff_name = staff["name"] if staff else current_user["username"]
        
        for usage in update_data.inventory_usage:
            # Find inventory item by barcode
            inventory_item = await db.inventory_items.find_one({"barcode": usage.barcode})
            
            if not inventory_item:
                raise HTTPException(
                    status_code=404,
                    detail=f"Item with barcode {usage.barcode} not found in inventory"
                )
            
            if inventory_item.get("status") != "active":
                raise HTTPException(
                    status_code=400,
                    detail=f"Item {inventory_item.get('item_name')} is inactive"
                )
            
            current_stock = inventory_item.get("current_quantity", 0)
            
            # Check if sufficient stock available
            if usage.quantity_used > current_stock:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock for {inventory_item.get('item_name')}. Available: {current_stock}, Requested: {usage.quantity_used}"
                )
            
            # Deduct stock
            new_quantity = current_stock - usage.quantity_used
            await db.inventory_items.update_one(
                {"_id": inventory_item["_id"]},
                {"$set": {"current_quantity": new_quantity, "updated_at": datetime.utcnow()}}
            )
            
            # Create inventory transaction record
            transaction = {
                "inventory_item_id": str(inventory_item["_id"]),
                "barcode": usage.barcode,
                "item_name": inventory_item.get("item_name"),
                "transaction_type": "stock_used",
                "quantity_change": -usage.quantity_used,  # Negative for usage
                "balance_after_transaction": new_quantity,
                "linked_job_id": job["job_id"],
                "linked_technician_id": current_user.get("staff_id"),
                "done_by_user_id": str(current_user["_id"]),
                "done_by_username": current_user["username"],
                "transaction_datetime": datetime.utcnow(),
                "remarks": f"Used in job {job['job_id']}"
            }
            await db.inventory_transactions.insert_one(transaction)
            
            # Create job inventory usage record
            job_usage = {
                "linked_job_id": job["job_id"],
                "linked_job_update_id": job_id,
                "inventory_item_id": str(inventory_item["_id"]),
                "barcode": usage.barcode,
                "item_name": inventory_item.get("item_name"),
                "quantity_used": usage.quantity_used,
                "technician_id": current_user.get("staff_id"),
                "technician_name": staff_name,
                "usage_datetime": datetime.utcnow(),
                "stock_after_usage": new_quantity
            }
            await db.job_inventory_usage.insert_one(job_usage)
    
    updated_job = await db.jobs.find_one({"_id": ObjectId(job_id)})
    return {"id": str(updated_job["_id"]), **{k: v for k, v in updated_job.items() if k != "_id"}}

# Job Updates History
@api_router.get("/jobs/{job_id}/updates")
async def get_job_updates(job_id: str, current_user: dict = Depends(get_current_user)):
    job = await db.jobs.find_one({"_id": ObjectId(job_id)})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    updates = await db.daily_updates.find({"job_id": job["job_id"]}).sort("update_time", -1).to_list(100)
    return [{**{k: v for k, v in u.items() if k != "_id"}} for u in updates]

# User Management Routes (Admin Only)
@api_router.get("/users")
async def get_users(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    users = await db.users.find().to_list(1000)
    return [{ "id": str(u["_id"]), "username": u["username"], "email": u["email"], "role": u["role"], "status": u.get("status", "active"), "staff_id": u.get("staff_id") } for u in users]

@api_router.put("/users/{user_id}/status")
async def update_user_status(user_id: str, status: str, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": {"status": status}})
    return {"message": "User status updated successfully"}

# Attendance Routes
@api_router.post("/attendance/checkin")
async def checkin(data: AttendanceCheckIn, current_user: dict = Depends(get_current_user)):
    today = datetime.utcnow().strftime("%Y-%m-%d")
    
    # Check if already checked in today
    existing = await db.attendance.find_one({"staff_id": data.staff_id, "date": today})
    if existing:
        raise HTTPException(status_code=400, detail="Already checked in today")
    
    attendance = {
        "staff_id": data.staff_id,
        "date": today,
        "checkin_time": datetime.utcnow(),
        "checkin_latitude": data.latitude,
        "checkin_longitude": data.longitude,
        "checkin_photo": data.photo,
        "checkin_remarks": data.remarks or "",
        "checkout_time": None,
        "checkout_latitude": None,
        "checkout_longitude": None,
        "checkout_photo": None,
        "checkout_remarks": None
    }
    
    result = await db.attendance.insert_one(attendance)
    
    return {
        "id": str(result.inserted_id),
        "staff_id": data.staff_id,
        "date": today,
        "checkin_time": attendance["checkin_time"].isoformat(),
        "message": "Checked in successfully"
    }

@api_router.post("/attendance/checkout")
async def checkout(data: AttendanceCheckOut, current_user: dict = Depends(get_current_user)):
    attendance = await db.attendance.find_one({"_id": ObjectId(data.attendance_id)})
    if not attendance:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    
    if attendance.get("checkout_time"):
        raise HTTPException(status_code=400, detail="Already checked out")
    
    await db.attendance.update_one(
        {"_id": ObjectId(data.attendance_id)},
        {
            "$set": {
                "checkout_time": datetime.utcnow(),
                "checkout_latitude": data.latitude,
                "checkout_longitude": data.longitude,
                "checkout_photo": data.photo,
                "checkout_remarks": data.remarks or ""
            }
        }
    )
    
    updated = await db.attendance.find_one({"_id": ObjectId(data.attendance_id)})
    return {"id": str(updated["_id"]), **{k: v for k, v in updated.items() if k != "_id"}}

@api_router.get("/attendance/staff/{staff_id}")
async def get_staff_attendance(staff_id: str, current_user: dict = Depends(get_current_user)):
    records = await db.attendance.find({"staff_id": staff_id}).sort("date", -1).to_list(100)
    return [{"id": str(r["_id"]), **{k: v for k, v in r.items() if k != "_id"}} for r in records]

@api_router.get("/attendance/today/{staff_id}")
async def get_today_attendance(staff_id: str, current_user: dict = Depends(get_current_user)):
    today = datetime.utcnow().strftime("%Y-%m-%d")
    record = await db.attendance.find_one({"staff_id": staff_id, "date": today})
    if record:
        return {"id": str(record["_id"]), **{k: v for k, v in record.items() if k != "_id"}}
    return None

# Invoice Routes
@api_router.post("/invoices")
async def create_invoice(invoice_data: InvoiceCreate, current_user: dict = Depends(get_current_user)):
    job = await db.jobs.find_one({"job_id": invoice_data.job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    profit = invoice_data.invoice_amount - invoice_data.expense - invoice_data.material_amount
    profit_percentage = (profit / invoice_data.invoice_amount * 100) if invoice_data.invoice_amount > 0 else 0
    
    invoice = {
        "job_id": invoice_data.job_id,
        "complete_date": datetime.utcnow(),
        "work_type": job["work_type"],
        "invoice_amount": invoice_data.invoice_amount,
        "expense": invoice_data.expense,
        "material_amount": invoice_data.material_amount,
        "profit": profit,
        "profit_percentage": profit_percentage,
        "collected_amount": invoice_data.collected_amount,
        "payment_mode": invoice_data.payment_mode,
        "payment_id": invoice_data.payment_id or "",
        "created_at": datetime.utcnow()
    }
    
    result = await db.invoices.insert_one(invoice)
    
    # Update job status to complete
    await db.jobs.update_one({"job_id": invoice_data.job_id}, {"$set": {"status": "complete"}})
    
    invoice["id"] = str(result.inserted_id)
    return invoice

@api_router.get("/invoices")
async def get_invoices(current_user: dict = Depends(get_current_user)):
    invoices = await db.invoices.find().sort("created_at", -1).to_list(1000)
    return [{"id": str(i["_id"]), **{k: v for k, v in i.items() if k != "_id"}} for i in invoices]

# Inventory Routes
@api_router.get("/inventory")
async def get_inventory(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["admin"]:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    items = await db.inventory_items.find().sort("created_at", -1).to_list(1000)
    return [{
        "id": str(item["_id"]),
        "barcode": item.get("barcode"),
        "item_name": item.get("item_name"),
        "category": item.get("category"),
        "brand": item.get("brand"),
        "unit_type": item.get("unit_type"),
        "purchase_price": item.get("purchase_price"),
        "selling_price": item.get("selling_price"),
        "current_quantity": item.get("current_quantity"),
        "minimum_stock_level": item.get("minimum_stock_level"),
        "item_photo": item.get("item_photo"),
        "remarks": item.get("remarks"),
        "status": item.get("status", "active"),
        "created_at": item.get("created_at")
    } for item in items]

@api_router.post("/inventory")
async def create_inventory_item(item_data: InventoryItemCreate, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Check for duplicate barcode
    existing_item = await db.inventory_items.find_one({"barcode": item_data.barcode})
    if existing_item:
        raise HTTPException(status_code=400, detail=f"Item with barcode {item_data.barcode} already exists")
    
    # Create inventory item
    item = {
        "barcode": item_data.barcode,
        "item_name": item_data.item_name,
        "category": item_data.category,
        "brand": item_data.brand,
        "unit_type": item_data.unit_type,
        "purchase_price": item_data.purchase_price,
        "selling_price": item_data.selling_price,
        "opening_quantity": item_data.opening_quantity,
        "current_quantity": item_data.opening_quantity,  # Initially same as opening
        "minimum_stock_level": item_data.minimum_stock_level,
        "item_photo": item_data.item_photo,
        "remarks": item_data.remarks,
        "status": "active",
        "created_at": datetime.utcnow(),
        "created_by": current_user["username"]
    }
    
    result = await db.inventory_items.insert_one(item)
    item_id = str(result.inserted_id)
    
    # Create opening stock transaction
    opening_transaction = {
        "inventory_item_id": item_id,
        "barcode": item_data.barcode,
        "item_name": item_data.item_name,
        "transaction_type": "opening_stock",
        "quantity_change": item_data.opening_quantity,
        "balance_after_transaction": item_data.opening_quantity,
        "linked_job_id": None,
        "linked_technician_id": None,
        "done_by_user_id": str(current_user["_id"]),
        "done_by_username": current_user["username"],
        "transaction_datetime": datetime.utcnow(),
        "remarks": "Opening stock"
    }
    await db.inventory_transactions.insert_one(opening_transaction)
    
    return {"id": item_id, "message": "Inventory item created successfully", **item}

@api_router.get("/inventory/{item_id}")
async def get_inventory_item(item_id: str, current_user: dict = Depends(get_current_user)):
    item = await db.inventory_items.find_one({"_id": ObjectId(item_id)})
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    
    # For technicians, hide purchase price
    if current_user["role"] == "technician":
        item.pop("purchase_price", None)
    
    return {"id": str(item["_id"]), **{k: v for k, v in item.items() if k != "_id"}}

@api_router.get("/inventory/barcode/{barcode}")
async def get_inventory_by_barcode(barcode: str, current_user: dict = Depends(get_current_user)):
    item = await db.inventory_items.find_one({"barcode": barcode})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found in inventory")
    
    if item.get("status") != "active":
        raise HTTPException(status_code=400, detail="Item is inactive")
    
    # For technicians, hide purchase price
    if current_user["role"] == "technician":
        item.pop("purchase_price", None)
    
    return {
        "id": str(item["_id"]),
        "barcode": item.get("barcode"),
        "item_name": item.get("item_name"),
        "category": item.get("category"),
        "current_quantity": item.get("current_quantity"),
        "unit_type": item.get("unit_type"),
        "selling_price": item.get("selling_price") if current_user["role"] == "admin" else None,
        "purchase_price": item.get("purchase_price") if current_user["role"] == "admin" else None,
    }

@api_router.put("/inventory/{item_id}")
async def update_inventory_item(item_id: str, update_data: InventoryItemUpdate, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    item = await db.inventory_items.find_one({"_id": ObjectId(item_id)})
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    
    # Check barcode uniqueness if being updated
    if update_data.barcode and update_data.barcode != item.get("barcode"):
        existing = await db.inventory_items.find_one({"barcode": update_data.barcode})
        if existing:
            raise HTTPException(status_code=400, detail="Barcode already exists")
    
    update_fields = {}
    for field, value in update_data.dict(exclude_unset=True).items():
        if value is not None:
            update_fields[field] = value
    
    if update_fields:
        update_fields["updated_at"] = datetime.utcnow()
        update_fields["updated_by"] = current_user["username"]
        await db.inventory_items.update_one({"_id": ObjectId(item_id)}, {"$set": update_fields})
    
    updated_item = await db.inventory_items.find_one({"_id": ObjectId(item_id)})
    return {"id": str(updated_item["_id"]), **{k: v for k, v in updated_item.items() if k != "_id"}}

@api_router.post("/inventory/adjust-stock")
async def adjust_stock(adjustment: StockAdjustment, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    item = await db.inventory_items.find_one({"_id": ObjectId(adjustment.inventory_item_id)})
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    
    new_quantity = item.get("current_quantity", 0) + adjustment.quantity_change
    
    if new_quantity < 0:
        raise HTTPException(status_code=400, detail="Stock cannot be negative")
    
    # Update stock
    await db.inventory_items.update_one(
        {"_id": ObjectId(adjustment.inventory_item_id)},
        {"$set": {"current_quantity": new_quantity, "updated_at": datetime.utcnow()}}
    )
    
    # Create transaction record
    transaction = {
        "inventory_item_id": adjustment.inventory_item_id,
        "barcode": item.get("barcode"),
        "item_name": item.get("item_name"),
        "transaction_type": "stock_adjusted",
        "quantity_change": adjustment.quantity_change,
        "balance_after_transaction": new_quantity,
        "linked_job_id": None,
        "linked_technician_id": None,
        "done_by_user_id": str(current_user["_id"]),
        "done_by_username": current_user["username"],
        "transaction_datetime": datetime.utcnow(),
        "remarks": adjustment.remarks
    }
    await db.inventory_transactions.insert_one(transaction)
    
    return {"message": "Stock adjusted successfully", "new_quantity": new_quantity}

# Inventory Transactions
@api_router.get("/inventory/{item_id}/transactions")
async def get_item_transactions(item_id: str, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    transactions = await db.inventory_transactions.find(
        {"inventory_item_id": item_id}
    ).sort("transaction_datetime", -1).to_list(1000)
    
    return [{
        "id": str(t["_id"]),
        "transaction_type": t.get("transaction_type"),
        "quantity_change": t.get("quantity_change"),
        "balance_after_transaction": t.get("balance_after_transaction"),
        "linked_job_id": t.get("linked_job_id"),
        "done_by_username": t.get("done_by_username"),
        "transaction_datetime": t.get("transaction_datetime"),
        "remarks": t.get("remarks")
    } for t in transactions]

@api_router.get("/inventory/transactions/all")
async def get_all_transactions(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    transactions = await db.inventory_transactions.find().sort("transaction_datetime", -1).to_list(5000)
    return [{
        "id": str(t["_id"]),
        "barcode": t.get("barcode"),
        "item_name": t.get("item_name"),
        "transaction_type": t.get("transaction_type"),
        "quantity_change": t.get("quantity_change"),
        "balance_after_transaction": t.get("balance_after_transaction"),
        "linked_job_id": t.get("linked_job_id"),
        "done_by_username": t.get("done_by_username"),
        "transaction_datetime": t.get("transaction_datetime"),
        "remarks": t.get("remarks")
    } for t in transactions]

# Inventory Summary
@api_router.get("/inventory/summary/stats")
async def get_inventory_summary(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    total_items = await db.inventory_items.count_documents({"status": "active"})
    
    # Get all items to calculate stock levels
    items = await db.inventory_items.find({"status": "active"}).to_list(10000)
    
    total_stock = sum(item.get("current_quantity", 0) for item in items)
    low_stock_items = [item for item in items if item.get("current_quantity", 0) <= item.get("minimum_stock_level", 0) and item.get("current_quantity", 0) > 0]
    out_of_stock_items = [item for item in items if item.get("current_quantity", 0) == 0]
    
    # Recently added (last 7 days)
    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    recently_added = await db.inventory_items.count_documents({
        "created_at": {"$gte": seven_days_ago},
        "status": "active"
    })
    
    # Recently used items from transactions
    recent_used_transactions = await db.inventory_transactions.find({
        "transaction_type": "stock_used",
        "transaction_datetime": {"$gte": seven_days_ago}
    }).sort("transaction_datetime", -1).limit(10).to_list(10)
    
    return {
        "total_items": total_items,
        "total_available_stock": total_stock,
        "low_stock_count": len(low_stock_items),
        "out_of_stock_count": len(out_of_stock_items),
        "recently_added_count": recently_added,
        "low_stock_items": [{
            "id": str(item["_id"]),
            "barcode": item.get("barcode"),
            "item_name": item.get("item_name"),
            "current_quantity": item.get("current_quantity"),
            "minimum_stock_level": item.get("minimum_stock_level")
        } for item in low_stock_items[:10]],
        "out_of_stock_items": [{
            "id": str(item["_id"]),
            "barcode": item.get("barcode"),
            "item_name": item.get("item_name")
        } for item in out_of_stock_items[:10]],
        "recently_used": [{
            "barcode": t.get("barcode"),
            "item_name": t.get("item_name"),
            "quantity_used": abs(t.get("quantity_change", 0)),
            "job_id": t.get("linked_job_id"),
            "date": t.get("transaction_datetime")
        } for t in recent_used_transactions]
    }

# Job Inventory Usage
@api_router.get("/jobs/{job_id}/inventory-usage")
async def get_job_inventory_usage(job_id: str, current_user: dict = Depends(get_current_user)):
    usage_records = await db.job_inventory_usage.find({"linked_job_id": job_id}).to_list(1000)
    
    return [{
        "id": str(u["_id"]),
        "barcode": u.get("barcode"),
        "item_name": u.get("item_name"),
        "quantity_used": u.get("quantity_used"),
        "technician_name": u.get("technician_name"),
        "usage_datetime": u.get("usage_datetime"),
        "stock_after_usage": u.get("stock_after_usage")
    } for u in usage_records]

# Dashboard Routes
@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: dict = Depends(get_current_user)):
    total_jobs = await db.jobs.count_documents({})
    pending_jobs = await db.jobs.count_documents({"status": "pending"})
    in_progress_jobs = await db.jobs.count_documents({"status": "in_progress"})
    completed_jobs = await db.jobs.count_documents({"status": "complete"})
    
    total_customers = await db.customers.count_documents({})
    total_staff = await db.staff.count_documents({})
    
    # Revenue calculation
    invoices = await db.invoices.find().to_list(10000)
    total_revenue = sum(inv.get("invoice_amount", 0) for inv in invoices)
    total_profit = sum(inv.get("profit", 0) for inv in invoices)
    total_expenses = sum(inv.get("expense", 0) + inv.get("material_amount", 0) for inv in invoices)
    
    return {
        "total_jobs": total_jobs,
        "pending_jobs": pending_jobs,
        "in_progress_jobs": in_progress_jobs,
        "completed_jobs": completed_jobs,
        "total_customers": total_customers,
        "total_staff": total_staff,
        "total_revenue": total_revenue,
        "total_profit": total_profit,
        "total_expenses": total_expenses
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
