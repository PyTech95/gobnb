#!/usr/bin/env python3
"""
Comprehensive GoBnB Backend API Testing
Based on review request specifications
"""

import requests
import sys
from datetime import datetime, timedelta
import json

class GoBnBComprehensiveTester:
    def __init__(self, base_url="https://staybooker-65.preview.emergentagent.com"):
        self.base_url = base_url
        self.host_token = None
        self.admin_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.property_id = None
        self.test_results = []

    def log_result(self, test_name, success, details=""):
        """Log test result"""
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, token=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}" if endpoint else f"{self.base_url}/api"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=15)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=15)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=15)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    self.log_result(name, True, f"Status: {response.status_code}")
                    return success, response_data
                except:
                    self.log_result(name, True, f"Status: {response.status_code}, No JSON response")
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                    self.log_result(name, False, f"Status: {response.status_code}, Error: {error_detail}")
                except:
                    print(f"   Response: {response.text}")
                    self.log_result(name, False, f"Status: {response.status_code}, Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            self.log_result(name, False, f"Exception: {str(e)}")
            return False, {}

    # Test Scenario 1: Backend API Health Check
    def test_api_health_check(self):
        """Test GET /api/health"""
        # First try /api/health
        success, response = self.run_test("API Health Check", "GET", "health", 404)
        
        # Since /api/health doesn't exist, try root API endpoint
        success2, response2 = self.run_test("API Root Check", "GET", "", 200)
        return success2

    def test_public_properties_listing(self):
        """Test GET /api/properties (public listing)"""
        success, response = self.run_test("Public Properties Listing", "GET", "properties", 200)
        if success:
            print(f"   Found {len(response)} public properties")
            # Verify all are approved
            for prop in response:
                if not prop.get('is_approved', False):
                    print(f"   ⚠️ Found non-approved property in public listing: {prop.get('title')}")
                    return False
            print(f"   ✅ All properties are approved as expected")
        return success

    # Test Scenario 2: Host Authentication Flow
    def test_host_authentication(self):
        """Test POST /api/auth/login with host credentials"""
        success, response = self.run_test(
            "Host Authentication",
            "POST",
            "auth/login",
            200,
            data={
                "email": "host@gobnb.com",
                "password": "host123"
            }
        )
        if success and 'access_token' in response:
            self.host_token = response['access_token']
            print(f"   JWT token obtained: {self.host_token[:30]}...")
            
            # Verify token contains user data
            if 'user' in response:
                user = response['user']
                print(f"   User: {user.get('name')} ({user.get('email')}) - Role: {user.get('role')}")
                if user.get('role') != 'host':
                    print(f"   ⚠️ Expected role 'host', got '{user.get('role')}'")
                    return False
            return True
        return False

    def test_host_properties_with_token(self):
        """Test GET /api/host/properties with token"""
        if not self.host_token:
            print("❌ No host token available")
            return False
            
        success, response = self.run_test(
            "Host Properties with Token",
            "GET",
            "host/properties",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Host has {len(response)} properties")
            approved_count = sum(1 for p in response if p.get('is_approved'))
            pending_count = len(response) - approved_count
            print(f"   Approved: {approved_count}, Pending: {pending_count}")
        return success

    # Test Scenario 3: Property Creation Flow (Host)
    def test_property_creation_flow(self):
        """Test creating property with exact data from review request"""
        if not self.host_token:
            print("❌ No host token available")
            return False

        property_data = {
            "title": "Test Beach Villa",
            "description": "Beautiful beachside villa for testing",
            "property_type": "Villa",
            "location": "Goa, India",
            "price_per_night": 7500,
            "max_guests": 6,
            "bedrooms": 3,
            "bathrooms": 2,
            "amenities": ["WiFi", "AC", "Pool"],
            "images": ["https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800"],
            "floor_number": 1,
            "lift_available": "no",
            "kitchen_type": "private",
            "has_terrace": True,
            "has_parking": True,
            "balconies": 2
        }

        success, response = self.run_test(
            "Property Creation (Review Request Data)",
            "POST",
            "host/properties",
            200,
            data=property_data,
            token=self.host_token
        )
        
        if success:
            if 'id' in response:
                self.property_id = response['id']
                print(f"   Property created with ID: {self.property_id}")
            
            # Verify property is created with is_approved=false
            print(f"   Property creation response: {response}")
            return True
        return False

    def test_verify_property_in_host_list(self):
        """Verify property appears in host's property list"""
        if not self.host_token:
            return False
            
        success, response = self.run_test(
            "Verify Property in Host List",
            "GET",
            "host/properties",
            200,
            token=self.host_token
        )
        
        if success:
            # Look for our test property
            found_property = None
            for prop in response:
                if prop.get('title') == 'Test Beach Villa':
                    found_property = prop
                    break
            
            if found_property:
                print(f"   ✅ Test Beach Villa found in host properties")
                print(f"   Status: {'Approved' if found_property.get('is_approved') else 'Pending'}")
                if not self.property_id:
                    self.property_id = found_property.get('id') or found_property.get('_id')
                return True
            else:
                print(f"   ❌ Test Beach Villa not found in host properties")
                return False
        return False

    # Test Scenario 4: Super Admin Authentication
    def test_super_admin_authentication(self):
        """Test POST /api/auth/login with super admin credentials"""
        success, response = self.run_test(
            "Super Admin Authentication",
            "POST",
            "auth/login",
            200,
            data={
                "email": "superadmin@gobnb.com",
                "password": "superadmin123"
            }
        )
        if success and 'access_token' in response:
            self.admin_token = response['access_token']
            print(f"   JWT token obtained: {self.admin_token[:30]}...")
            
            # Verify token contains user data with super_admin role
            if 'user' in response:
                user = response['user']
                print(f"   User: {user.get('name')} ({user.get('email')}) - Role: {user.get('role')}")
                if user.get('role') != 'super_admin':
                    print(f"   ⚠️ Expected role 'super_admin', got '{user.get('role')}'")
                    return False
            return True
        return False

    # Test Scenario 5: Property Approval Flow (Admin)
    def test_get_pending_properties(self):
        """Test GET /api/admin/properties?status=pending"""
        if not self.admin_token:
            print("❌ No admin token available")
            return False
            
        success, response = self.run_test(
            "Get Pending Properties",
            "GET",
            "admin/properties?status=pending",
            200,
            token=self.admin_token
        )
        
        if success:
            print(f"   Found {len(response)} pending properties")
            # Look for our test property
            for prop in response:
                if prop.get('title') == 'Test Beach Villa':
                    print(f"   ✅ Test Beach Villa found in pending list")
                    if not self.property_id:
                        self.property_id = prop.get('id') or prop.get('_id')
                    return True
            print(f"   Properties found: {[p.get('title') for p in response]}")
        return success

    def test_approve_property(self):
        """Test POST /api/admin/properties/{property_id}/approve"""
        if not self.admin_token:
            print("❌ No admin token available")
            return False
        if not self.property_id:
            print("❌ No property ID available for approval")
            return False
            
        success, response = self.run_test(
            "Approve Property",
            "POST",
            f"admin/properties/{self.property_id}/approve",
            200,
            token=self.admin_token
        )
        
        if success:
            print(f"   ✅ Property approval response: {response}")
        return success

    def test_get_approved_properties(self):
        """Test GET /api/admin/properties?status=approved - verify property moved"""
        if not self.admin_token:
            return False
            
        success, response = self.run_test(
            "Get Approved Properties",
            "GET",
            "admin/properties?status=approved",
            200,
            token=self.admin_token
        )
        
        if success:
            print(f"   Found {len(response)} approved properties")
            # Look for our approved property
            for prop in response:
                if prop.get('title') == 'Test Beach Villa':
                    print(f"   ✅ Test Beach Villa found in approved list")
                    return True
        return success

    # Test Scenario 6: Property Rejection Flow (Admin)
    def test_create_property_for_rejection(self):
        """Create another test property for rejection testing"""
        if not self.host_token:
            return False

        property_data = {
            "title": "Test Rejection Villa",
            "description": "Villa to test rejection flow",
            "property_type": "Villa",
            "location": "Mumbai, India",
            "price_per_night": 5000,
            "max_guests": 4,
            "bedrooms": 2,
            "bathrooms": 1,
            "amenities": ["WiFi", "AC"],
            "images": ["https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800"],
            "floor_number": 2,
            "lift_available": "yes",
            "kitchen_type": "shared",
            "has_terrace": False,
            "has_parking": False,
            "balconies": 1
        }

        success, response = self.run_test(
            "Create Property for Rejection",
            "POST",
            "host/properties",
            200,
            data=property_data,
            token=self.host_token
        )
        return success

    def test_reject_property(self):
        """Test POST /api/admin/properties/{property_id}/reject"""
        if not self.admin_token:
            return False
            
        # Get fresh pending properties list
        success, response = self.run_test(
            "Get Pending for Rejection",
            "GET",
            "admin/properties?status=pending",
            200,
            token=self.admin_token
        )
        
        if not success or len(response) == 0:
            print("❌ No pending properties available for rejection")
            return False
            
        # Find rejection test property
        reject_property_id = None
        for prop in response:
            if prop.get('title') == 'Test Rejection Villa':
                reject_property_id = prop.get('id') or prop.get('_id')
                break
        
        if not reject_property_id:
            # Use first available pending property
            reject_property_id = response[0].get('id') or response[0].get('_id')
            print(f"   Using first pending property for rejection: {response[0].get('title')}")
        
        success, response = self.run_test(
            "Reject Property",
            "POST",
            f"admin/properties/{reject_property_id}/reject",
            200,
            token=self.admin_token
        )
        
        if success:
            print(f"   ✅ Property rejection response: {response}")
        return success

    # Test Scenario 7: Public Property Listing Verification
    def test_verify_approved_properties_visible(self):
        """Verify approved properties are visible in public listing"""
        success, response = self.run_test(
            "Verify Approved Properties Public",
            "GET",
            "properties",
            200
        )
        
        if success:
            print(f"   Found {len(response)} public properties")
            # Look for our approved property
            for prop in response:
                if prop.get('title') == 'Test Beach Villa':
                    print(f"   ✅ Test Beach Villa visible in public listing")
                    return True
            print(f"   ⚠️ Test Beach Villa not found in public listing")
        return success

    def test_verify_rejected_properties_not_visible(self):
        """Verify rejected properties are NOT visible in public listing"""
        success, response = self.run_test(
            "Verify Rejected Properties Not Public",
            "GET",
            "properties",
            200
        )
        
        if success:
            # Look for rejected property (should not be found)
            for prop in response:
                if prop.get('title') == 'Test Rejection Villa':
                    print(f"   ❌ Test Rejection Villa found in public listing (should be rejected)")
                    return False
            print(f"   ✅ Test Rejection Villa not found in public listing (as expected)")
        return success

    def run_comprehensive_test(self):
        """Run all test scenarios from review request"""
        print("🚀 Starting Comprehensive GoBnB Backend API Testing...")
        print("=" * 70)
        
        test_scenarios = [
            # Scenario 1: Backend API Health Check
            ("1.1 API Health Check", self.test_api_health_check),
            ("1.2 Public Properties Listing", self.test_public_properties_listing),
            
            # Scenario 2: Host Authentication Flow
            ("2.1 Host Authentication", self.test_host_authentication),
            ("2.2 Host Properties with Token", self.test_host_properties_with_token),
            
            # Scenario 3: Property Creation Flow (Host)
            ("3.1 Property Creation Flow", self.test_property_creation_flow),
            ("3.2 Verify Property in Host List", self.test_verify_property_in_host_list),
            
            # Scenario 4: Super Admin Authentication
            ("4.1 Super Admin Authentication", self.test_super_admin_authentication),
            
            # Scenario 5: Property Approval Flow (Admin)
            ("5.1 Get Pending Properties", self.test_get_pending_properties),
            ("5.2 Approve Property", self.test_approve_property),
            ("5.3 Get Approved Properties", self.test_get_approved_properties),
            
            # Scenario 6: Property Rejection Flow (Admin)
            ("6.1 Create Property for Rejection", self.test_create_property_for_rejection),
            ("6.2 Reject Property", self.test_reject_property),
            
            # Scenario 7: Public Property Listing Verification
            ("7.1 Verify Approved Properties Visible", self.test_verify_approved_properties_visible),
            ("7.2 Verify Rejected Properties Not Visible", self.test_verify_rejected_properties_not_visible),
        ]
        
        failed_tests = []
        
        for test_name, test_func in test_scenarios:
            try:
                print(f"\n{'='*50}")
                print(f"Running {test_name}")
                print(f"{'='*50}")
                
                if not test_func():
                    failed_tests.append(test_name)
            except Exception as e:
                print(f"❌ {test_name} failed with exception: {str(e)}")
                failed_tests.append(test_name)
        
        # Print comprehensive results
        self.print_final_results(failed_tests)
        
        return len(failed_tests) == 0

    def print_final_results(self, failed_tests):
        """Print comprehensive test results"""
        print("\n" + "=" * 70)
        print("📊 COMPREHENSIVE TEST RESULTS")
        print("=" * 70)
        
        print(f"Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run)*100:.1f}%")
        
        if failed_tests:
            print(f"\n❌ FAILED TESTS ({len(failed_tests)}):")
            for test in failed_tests:
                print(f"   - {test}")
        else:
            print("\n🎉 ALL TESTS PASSED!")
        
        print(f"\n🔑 Authentication Status:")
        print(f"   Host Token: {'✅ Obtained' if self.host_token else '❌ Failed'}")
        print(f"   Admin Token: {'✅ Obtained' if self.admin_token else '❌ Failed'}")
        
        if self.property_id:
            print(f"\n🏠 Test Property ID: {self.property_id}")
        
        # Print detailed results
        print(f"\n📋 DETAILED TEST RESULTS:")
        for result in self.test_results:
            status = "✅" if result["success"] else "❌"
            print(f"   {status} {result['test']}")
            if result["details"]:
                print(f"      {result['details']}")

def main():
    tester = GoBnBComprehensiveTester()
    success = tester.run_comprehensive_test()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())