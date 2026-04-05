import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from datetime import datetime, timedelta
import os
from dotenv import load_dotenv

load_dotenv()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

async def seed_database():
    # Connect to MongoDB
    mongo_url = os.environ['MONGO_URL']
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ['DB_NAME']]
    
    # Clear existing data
    print("Clearing existing data...")
    await db.users.delete_many({})
    await db.staff.delete_many({})
    await db.customers.delete_many({})
    await db.jobs.delete_many({})
    await db.daily_updates.delete_many({})
    await db.attendance.delete_many({})
    await db.invoices.delete_many({})
    
    # Create Admin User
    print("Creating admin user...")
    admin_user = {
        "username": "Admin",
        "email": "admin@baangs.com",
        "password_hash": pwd_context.hash("admin123"),
        "role": "admin",
        "staff_id": None,
        "status": "active",
        "created_at": datetime.utcnow()
    }
    await db.users.insert_one(admin_user)
    
    # Create Staff Members
    print("Creating staff members...")
    staff_data = [
        {"name": "Rajesh Kumar", "phone_number": "9876543210", "skill": "CCTV Installation"},
        {"name": "Amit Singh", "phone_number": "9876543211", "skill": "Network Setup"},
        {"name": "Vijay Sharma", "phone_number": "9876543212", "skill": "Maintenance"},
    ]
    
    staff_ids = []
    for staff in staff_data:
        staff["created_at"] = datetime.utcnow()
        result = await db.staff.insert_one(staff)
        staff_ids.append(str(result.inserted_id))
        
        # Create technician user for each staff
        tech_user = {
            "username": staff["name"],
            "email": f"{staff['name'].lower().replace(' ', '.')}@baangs.com",
            "password_hash": pwd_context.hash("tech123"),
            "role": "technician",
            "staff_id": str(result.inserted_id),
            "status": "active",
            "created_at": datetime.utcnow()
        }
        await db.users.insert_one(tech_user)
    
    # Create Customers
    print("Creating customers...")
    customers_data = [
        {
            "customer_id": "CUST-0001",
            "name": "Sharma Electronics",
            "phone_number": "9123456789",
            "location": "MG Road, Bangalore",
            "site_type": "Commercial",
            "first_request_date": datetime.utcnow() - timedelta(days=30),
            "latest_request_date": datetime.utcnow() - timedelta(days=5),
            "total_jobs": 3
        },
        {
            "customer_id": "CUST-0002",
            "name": "Rajesh Gupta",
            "phone_number": "9123456790",
            "location": "Indiranagar, Bangalore",
            "site_type": "Residential",
            "first_request_date": datetime.utcnow() - timedelta(days=15),
            "latest_request_date": datetime.utcnow() - timedelta(days=15),
            "total_jobs": 1
        },
        {
            "customer_id": "CUST-0003",
            "name": "Tech Park Solutions",
            "phone_number": "9123456791",
            "location": "Whitefield, Bangalore",
            "site_type": "Commercial",
            "first_request_date": datetime.utcnow() - timedelta(days=20),
            "latest_request_date": datetime.utcnow() - timedelta(days=2),
            "total_jobs": 2
        },
    ]
    
    customer_ids = []
    for customer in customers_data:
        result = await db.customers.insert_one(customer)
        customer_ids.append(str(result.inserted_id))
    
    # Create Jobs
    print("Creating sample jobs...")
    today = datetime.utcnow().strftime("%Y%m%d")
    
    jobs_data = [
        {
            "job_id": f"JOB-{today}-001",
            "customer_id": customer_ids[0],
            "customer_name": "Sharma Electronics",
            "phone_number": "9123456789",
            "location": "MG Road, Bangalore",
            "site_type": "Commercial",
            "work_type": "Installation",
            "complaint": "Need 8 CCTV cameras installed in retail store",
            "photo": None,
            "assigned_staff_id": staff_ids[0],
            "priority": "high",
            "scheduled_date": (datetime.utcnow() + timedelta(days=1)).isoformat(),
            "preferred_time": "10:00 AM",
            "service_request_date": datetime.utcnow().isoformat(),
            "status": "pending",
            "created_at": datetime.utcnow()
        },
        {
            "job_id": f"JOB-{today}-002",
            "customer_id": customer_ids[1],
            "customer_name": "Rajesh Gupta",
            "phone_number": "9123456790",
            "location": "Indiranagar, Bangalore",
            "site_type": "Residential",
            "work_type": "Maintenance",
            "complaint": "Camera not recording properly",
            "photo": None,
            "assigned_staff_id": staff_ids[1],
            "priority": "medium",
            "scheduled_date": datetime.utcnow().isoformat(),
            "preferred_time": "2:00 PM",
            "service_request_date": datetime.utcnow().isoformat(),
            "status": "in_progress",
            "created_at": datetime.utcnow()
        },
        {
            "job_id": f"JOB-{today}-003",
            "customer_id": customer_ids[2],
            "customer_name": "Tech Park Solutions",
            "phone_number": "9123456791",
            "location": "Whitefield, Bangalore",
            "site_type": "Commercial",
            "work_type": "Repair",
            "complaint": "DVR system failure, needs replacement",
            "photo": None,
            "assigned_staff_id": staff_ids[2],
            "priority": "urgent",
            "scheduled_date": datetime.utcnow().isoformat(),
            "preferred_time": "11:00 AM",
            "service_request_date": datetime.utcnow().isoformat(),
            "status": "in_progress",
            "created_at": datetime.utcnow()
        },
    ]
    
    for job in jobs_data:
        await db.jobs.insert_one(job)
    
    # Create sample invoice
    print("Creating sample invoice...")
    invoice = {
        "job_id": f"JOB-{(datetime.utcnow() - timedelta(days=5)).strftime('%Y%m%d')}-001",
        "complete_date": datetime.utcnow() - timedelta(days=5),
        "work_type": "Installation",
        "invoice_amount": 25000,
        "expense": 3000,
        "material_amount": 15000,
        "profit": 7000,
        "profit_percentage": 28.0,
        "collected_amount": 25000,
        "payment_mode": "UPI",
        "payment_id": "TXN123456789",
        "created_at": datetime.utcnow() - timedelta(days=5)
    }
    await db.invoices.insert_one(invoice)
    
    print("✅ Database seeded successfully!")
    print("\n📋 Test Credentials:")
    print("=" * 50)
    print("Admin Account:")
    print("  Email: admin@baangs.com")
    print("  Password: admin123")
    print("\nTechnician Account:")
    print("  Email: rajesh.kumar@baangs.com")
    print("  Password: tech123")
    print("=" * 50)
    
    client.close()

if __name__ == "__main__":
    asyncio.run(seed_database())
