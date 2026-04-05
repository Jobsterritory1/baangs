#!/usr/bin/env python3
"""
Baangs Field Service Management Backend API Tests
Tests all backend APIs with proper authentication and data validation
"""

import requests
import json
import sys
from datetime import datetime, timedelta

# Backend URL from frontend .env
BASE_URL = "https://baangs-hub.preview.emergentagent.com/api"

# Test credentials from test_credentials.md
ADMIN_CREDENTIALS = {
    "email": "admin@baangs.com",
    "password": "admin123"
}

TECHNICIAN_CREDENTIALS = {
    "email": "rajesh.kumar@baangs.com", 
    "password": "tech123"
}

class BaangsAPITester:
    def __init__(self):
        self.admin_token = None
        self.technician_token = None
        self.test_results = []
        self.job_ids = []
        
    def log_test(self, test_name, success, details="", response_data=None):
        """Log test results"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}")
        if details:
            print(f"   Details: {details}")
        if response_data and not success:
            print(f"   Response: {response_data}")
        print()
        
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details,
            "response": response_data
        })
    
    def test_admin_login(self):
        """Test admin login"""
        try:
            response = requests.post(f"{BASE_URL}/auth/login", json=ADMIN_CREDENTIALS)
            
            if response.status_code == 200:
                data = response.json()
                if "access_token" in data and data.get("user", {}).get("role") == "admin":
                    self.admin_token = data["access_token"]
                    self.log_test("Admin Login", True, f"Admin user: {data['user']['email']}")
                    return True
                else:
                    self.log_test("Admin Login", False, "Invalid response structure", data)
            else:
                self.log_test("Admin Login", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Admin Login", False, f"Exception: {str(e)}")
        return False
    
    def test_technician_login(self):
        """Test technician login"""
        try:
            response = requests.post(f"{BASE_URL}/auth/login", json=TECHNICIAN_CREDENTIALS)
            
            if response.status_code == 200:
                data = response.json()
                if "access_token" in data and data.get("user", {}).get("role") == "technician":
                    self.technician_token = data["access_token"]
                    self.log_test("Technician Login", True, f"Technician user: {data['user']['email']}")
                    return True
                else:
                    self.log_test("Technician Login", False, "Invalid response structure", data)
            else:
                self.log_test("Technician Login", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Technician Login", False, f"Exception: {str(e)}")
        return False
    
    def test_invalid_login(self):
        """Test invalid credentials"""
        try:
            invalid_creds = {"email": "invalid@test.com", "password": "wrongpass"}
            response = requests.post(f"{BASE_URL}/auth/login", json=invalid_creds)
            
            if response.status_code == 401:
                self.log_test("Invalid Login (401 Expected)", True, "Correctly rejected invalid credentials")
                return True
            else:
                self.log_test("Invalid Login (401 Expected)", False, f"Expected 401, got {response.status_code}")
                
        except Exception as e:
            self.log_test("Invalid Login (401 Expected)", False, f"Exception: {str(e)}")
        return False
    
    def test_auth_me(self):
        """Test /auth/me endpoint with admin token"""
        if not self.admin_token:
            self.log_test("Auth Me (Admin)", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            response = requests.get(f"{BASE_URL}/auth/me", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("role") == "admin" and data.get("email") == ADMIN_CREDENTIALS["email"]:
                    self.log_test("Auth Me (Admin)", True, f"User details verified: {data['email']}")
                    return True
                else:
                    self.log_test("Auth Me (Admin)", False, "Invalid user details", data)
            else:
                self.log_test("Auth Me (Admin)", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Auth Me (Admin)", False, f"Exception: {str(e)}")
        return False
    
    def test_get_jobs_admin(self):
        """Test GET /jobs with admin token"""
        if not self.admin_token:
            self.log_test("Get Jobs (Admin)", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            response = requests.get(f"{BASE_URL}/jobs", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    # Store job IDs for later tests
                    self.job_ids = [job.get("id") for job in data if job.get("id")]
                    self.log_test("Get Jobs (Admin)", True, f"Retrieved {len(data)} jobs")
                    return True
                else:
                    self.log_test("Get Jobs (Admin)", False, "Response is not a list", data)
            else:
                self.log_test("Get Jobs (Admin)", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Get Jobs (Admin)", False, f"Exception: {str(e)}")
        return False
    
    def test_get_jobs_technician(self):
        """Test GET /jobs with technician token (should only see assigned jobs)"""
        if not self.technician_token:
            self.log_test("Get Jobs (Technician)", False, "No technician token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.technician_token}"}
            response = requests.get(f"{BASE_URL}/jobs", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_test("Get Jobs (Technician)", True, f"Technician sees {len(data)} assigned jobs")
                    return True
                else:
                    self.log_test("Get Jobs (Technician)", False, "Response is not a list", data)
            else:
                self.log_test("Get Jobs (Technician)", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Get Jobs (Technician)", False, f"Exception: {str(e)}")
        return False
    
    def test_get_specific_job(self):
        """Test GET /jobs/{job_id}"""
        if not self.admin_token or not self.job_ids:
            self.log_test("Get Specific Job", False, "No admin token or job IDs available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            job_id = self.job_ids[0]  # Use first job ID
            response = requests.get(f"{BASE_URL}/jobs/{job_id}", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("id") == job_id:
                    self.log_test("Get Specific Job", True, f"Retrieved job: {data.get('job_id', 'N/A')}")
                    return True
                else:
                    self.log_test("Get Specific Job", False, "Job ID mismatch", data)
            else:
                self.log_test("Get Specific Job", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Get Specific Job", False, f"Exception: {str(e)}")
        return False
    
    def test_create_job(self):
        """Test POST /jobs (admin only)"""
        if not self.admin_token:
            self.log_test("Create Job", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            tomorrow = (datetime.now() + timedelta(days=1)).isoformat()
            
            job_data = {
                "customer_phone": "9999888777",
                "customer_name": "Test Customer Ltd",
                "location": "Test Location, Bangalore",
                "site_type": "Commercial",
                "work_type": "Installation",
                "complaint": "Test CCTV installation for API testing",
                "priority": "medium",
                "scheduled_date": tomorrow,
                "preferred_time": "10:00 AM"
            }
            
            response = requests.post(f"{BASE_URL}/jobs", json=job_data, headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("job_id") and data.get("customer_name") == job_data["customer_name"]:
                    self.job_ids.append(data.get("id"))  # Store new job ID
                    self.log_test("Create Job", True, f"Created job: {data.get('job_id')}")
                    return True
                else:
                    self.log_test("Create Job", False, "Invalid job creation response", data)
            else:
                self.log_test("Create Job", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Create Job", False, f"Exception: {str(e)}")
        return False
    
    def test_update_job(self):
        """Test PUT /jobs/{job_id}"""
        if not self.admin_token or not self.job_ids:
            self.log_test("Update Job", False, "No admin token or job IDs available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            job_id = self.job_ids[-1]  # Use last job ID (newly created)
            
            update_data = {
                "status": "in_progress",
                "visit_notes": "Started work on API test job"
            }
            
            response = requests.put(f"{BASE_URL}/jobs/{job_id}", json=update_data, headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("status") == "in_progress":
                    self.log_test("Update Job", True, f"Updated job status to: {data.get('status')}")
                    return True
                else:
                    self.log_test("Update Job", False, "Status not updated correctly", data)
            else:
                self.log_test("Update Job", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Update Job", False, f"Exception: {str(e)}")
        return False
    
    def test_get_staff(self):
        """Test GET /staff"""
        if not self.admin_token:
            self.log_test("Get Staff", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            response = requests.get(f"{BASE_URL}/staff", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list) and len(data) > 0:
                    staff_names = [staff.get("name") for staff in data]
                    self.log_test("Get Staff", True, f"Retrieved {len(data)} staff members: {', '.join(staff_names)}")
                    return True
                else:
                    self.log_test("Get Staff", False, "No staff members found", data)
            else:
                self.log_test("Get Staff", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Get Staff", False, f"Exception: {str(e)}")
        return False
    
    def test_get_customers(self):
        """Test GET /customers"""
        if not self.admin_token:
            self.log_test("Get Customers", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            response = requests.get(f"{BASE_URL}/customers", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list) and len(data) > 0:
                    self.log_test("Get Customers", True, f"Retrieved {len(data)} customers")
                    return True
                else:
                    self.log_test("Get Customers", False, "No customers found", data)
            else:
                self.log_test("Get Customers", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Get Customers", False, f"Exception: {str(e)}")
        return False
    
    def test_search_customer(self):
        """Test GET /customers/search"""
        if not self.admin_token:
            self.log_test("Search Customer", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            # Search for seeded customer phone
            response = requests.get(f"{BASE_URL}/customers/search?phone=9123456789", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                if data and data.get("name") == "Sharma Electronics":
                    self.log_test("Search Customer", True, f"Found customer: {data.get('name')}")
                    return True
                else:
                    self.log_test("Search Customer", False, "Customer not found or incorrect data", data)
            else:
                self.log_test("Search Customer", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Search Customer", False, f"Exception: {str(e)}")
        return False
    
    def test_dashboard_stats(self):
        """Test GET /dashboard/stats"""
        if not self.admin_token:
            self.log_test("Dashboard Stats", False, "No admin token available")
            return False
            
        try:
            headers = {"Authorization": f"Bearer {self.admin_token}"}
            response = requests.get(f"{BASE_URL}/dashboard/stats", headers=headers)
            
            if response.status_code == 200:
                data = response.json()
                required_fields = ["total_jobs", "pending_jobs", "in_progress_jobs", "completed_jobs", 
                                 "total_customers", "total_staff", "total_revenue", "total_profit"]
                
                if all(field in data for field in required_fields):
                    self.log_test("Dashboard Stats", True, 
                                f"Jobs: {data['total_jobs']}, Customers: {data['total_customers']}, "
                                f"Staff: {data['total_staff']}, Revenue: ₹{data['total_revenue']}")
                    return True
                else:
                    missing = [f for f in required_fields if f not in data]
                    self.log_test("Dashboard Stats", False, f"Missing fields: {missing}", data)
            else:
                self.log_test("Dashboard Stats", False, f"Status: {response.status_code}", response.text)
                
        except Exception as e:
            self.log_test("Dashboard Stats", False, f"Exception: {str(e)}")
        return False
    
    def test_unauthorized_access(self):
        """Test accessing protected endpoints without token"""
        try:
            response = requests.get(f"{BASE_URL}/jobs")
            
            if response.status_code == 403:  # FastAPI returns 403 for missing auth
                self.log_test("Unauthorized Access (403 Expected)", True, "Correctly blocked unauthorized access")
                return True
            else:
                self.log_test("Unauthorized Access (403 Expected)", False, f"Expected 403, got {response.status_code}")
                
        except Exception as e:
            self.log_test("Unauthorized Access (403 Expected)", False, f"Exception: {str(e)}")
        return False
    
    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Baangs Field Service Management API Tests")
        print("=" * 60)
        print()
        
        # Authentication Tests
        print("🔐 AUTHENTICATION TESTS")
        print("-" * 30)
        self.test_admin_login()
        self.test_technician_login()
        self.test_invalid_login()
        self.test_auth_me()
        self.test_unauthorized_access()
        
        # Jobs API Tests
        print("📋 JOBS API TESTS")
        print("-" * 20)
        self.test_get_jobs_admin()
        self.test_get_jobs_technician()
        self.test_get_specific_job()
        self.test_create_job()
        self.test_update_job()
        
        # Staff API Tests
        print("👥 STAFF API TESTS")
        print("-" * 20)
        self.test_get_staff()
        
        # Customers API Tests
        print("🏢 CUSTOMERS API TESTS")
        print("-" * 25)
        self.test_get_customers()
        self.test_search_customer()
        
        # Dashboard API Tests
        print("📊 DASHBOARD API TESTS")
        print("-" * 25)
        self.test_dashboard_stats()
        
        # Summary
        print("=" * 60)
        print("📈 TEST SUMMARY")
        print("=" * 60)
        
        passed = sum(1 for result in self.test_results if result["success"])
        total = len(self.test_results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {total - passed}")
        print(f"Success Rate: {(passed/total)*100:.1f}%")
        
        if total - passed > 0:
            print("\n❌ FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  - {result['test']}: {result['details']}")
        
        return passed == total

if __name__ == "__main__":
    tester = BaangsAPITester()
    success = tester.run_all_tests()
    sys.exit(0 if success else 1)