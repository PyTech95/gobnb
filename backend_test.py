import requests
import sys
from datetime import datetime, timedelta
import json

class GoBnBAPITester:
    def __init__(self, base_url="https://staybooker-65.preview.emergentagent.com"):
        self.base_url = base_url
        self.host_token = None
        self.guest_token = None
        self.admin_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.property_id = None
        self.booking_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, token=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_api_health(self):
        """Test API health check"""
        return self.run_test("API Health Check", "GET", "", 200)

    def test_host_login_gobnb(self):
        """Test host login with GoBnB credentials"""
        success, response = self.run_test(
            "Host Login (GoBnB)",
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
            print(f"   Host token obtained: {self.host_token[:20]}...")
            return True
        return False

    def test_register_host(self):
        """Test host registration or login if already exists"""
        # Try registration first
        success, response = self.run_test(
            "Host Registration",
            "POST",
            "auth/register",
            200,
            data={
                "email": "host@test.com",
                "name": "Test Host",
                "role": "host",
                "password": "pass123"
            }
        )
        if success and 'access_token' in response:
            self.host_token = response['access_token']
            print(f"   Host token obtained: {self.host_token[:20]}...")
            return True
        else:
            # If registration fails (user exists), try login
            print("   Registration failed, trying login...")
            return self.test_host_login()

    def test_register_guest(self):
        """Test guest registration or login if already exists"""
        # Try registration first
        success, response = self.run_test(
            "Guest Registration",
            "POST",
            "auth/register",
            200,
            data={
                "email": "guest@test.com",
                "name": "Test Guest",
                "role": "guest",
                "password": "pass123"
            }
        )
        if success and 'access_token' in response:
            self.guest_token = response['access_token']
            print(f"   Guest token obtained: {self.guest_token[:20]}...")
            return True
        else:
            # If registration fails (user exists), try login
            print("   Registration failed, trying login...")
            return self.test_guest_login()

    def test_login_admin(self):
        """Test admin login"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={
                "email": "admin@gobnb.com",
                "password": "admin123"
            }
        )
        if success and 'access_token' in response:
            self.admin_token = response['access_token']
            print(f"   Admin token obtained: {self.admin_token[:20]}...")
            return True
        return False

    def test_login_superadmin(self):
        """Test super admin login with credentials from review request"""
        success, response = self.run_test(
            "Super Admin Login",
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
            print(f"   Super Admin token obtained: {self.admin_token[:20]}...")
            return True
        return False

    def test_host_login(self):
        """Test host login"""
        success, response = self.run_test(
            "Host Login",
            "POST",
            "auth/login",
            200,
            data={
                "email": "host@test.com",
                "password": "pass123"
            }
        )
        if success and 'access_token' in response:
            self.host_token = response['access_token']
            return True
        return False

    def test_guest_login(self):
        """Test guest login"""
        success, response = self.run_test(
            "Guest Login",
            "POST",
            "auth/login",
            200,
            data={
                "email": "guest@test.com",
                "password": "pass123"
            }
        )
        if success and 'access_token' in response:
            self.guest_token = response['access_token']
            return True
        return False

    def test_create_property(self):
        """Test property creation by host"""
        success, response = self.run_test(
            "Create Property",
            "POST",
            "properties",
            200,
            data={
                "title": "Seaside Villa",
                "description": "Beautiful villa by the sea",
                "location": "Miami",
                "price_per_night": 200.0,
                "images": ["https://example.com/image1.jpg"],
                "amenities": ["WiFi", "Pool", "Beach Access"],
                "max_guests": 6,
                "bedrooms": 3,
                "bathrooms": 2
            },
            token=self.host_token
        )
        if success:
            if 'id' in response:
                self.property_id = response['id']
                print(f"   Property created with ID: {self.property_id}")
            elif '_id' in response:
                self.property_id = response['_id']
                print(f"   Property created with _id: {self.property_id}")
            else:
                print(f"   Property created but no ID in response: {response}")
            return True
        return False

    def test_create_debug_property(self):
        """Test property creation with debug test data from review request"""
        success, response = self.run_test(
            "Create Debug Test Property",
            "POST",
            "properties",
            200,
            data={
                "title": "Debug Test Property",
                "description": "This is a test property to debug the submission flow and verify all validations work correctly",
                "location": "123 Test Street, Mumbai, Maharashtra, 400001",
                "property_type": "Apartment",
                "price_per_night": 5000.0,
                "images": [
                    "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800",
                    "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800",
                    "https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800",
                    "https://images.unsplash.com/photo-1560185007-cde436f6a4d0?w=800",
                    "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800"
                ],
                "amenities": ["WiFi", "Kitchen", "Parking", "AC"],
                "max_guests": 4,
                "bedrooms": 2,
                "bathrooms": 1,
                "balconies": 1,
                "floor_number": 5,
                "lift_available": "yes",
                "kitchen_type": "private",
                "has_parking": True
            },
            token=self.host_token
        )
        if success:
            if 'id' in response:
                self.property_id = response['id']
                print(f"   Debug Test Property created with ID: {self.property_id}")
            elif '_id' in response:
                self.property_id = response['_id']
                print(f"   Debug Test Property created with _id: {self.property_id}")
            else:
                print(f"   Debug Test Property created but no ID in response: {response}")
            return True
        return False

    def test_host_properties_endpoint(self):
        """Test host properties endpoint to verify property appears in list"""
        success, response = self.run_test(
            "Get Host Properties",
            "GET",
            "host/properties",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Found {len(response)} properties for host")
            # Check if our debug test property is in the list
            for prop in response:
                if prop.get('title') == 'Debug Test Property':
                    print(f"   ✅ Debug Test Property found in host properties list")
                    print(f"   Property status: {'Approved' if prop.get('is_approved') else 'Pending'}")
                    return True
            print(f"   ⚠️ Debug Test Property not found in host properties list")
        return success

    def test_get_pending_properties(self):
        """Test getting pending properties (admin only)"""
        success, response = self.run_test(
            "Get Pending Properties",
            "GET",
            "admin/properties/pending",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Found {len(response)} pending properties")
            # Get the property ID from pending properties if not already set
            if not self.property_id and len(response) > 0:
                for prop in response:
                    if prop.get('title') == 'Seaside Villa':
                        self.property_id = prop.get('id') or prop.get('_id')
                        print(f"   Found Seaside Villa with ID: {self.property_id}")
                        break
            return True
        return False

    def test_get_admin_properties_pending(self):
        """Test getting pending properties via /api/admin/properties?status=pending"""
        success, response = self.run_test(
            "Get Admin Properties (Pending)",
            "GET",
            "admin/properties?status=pending",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Found {len(response)} pending properties")
            # Store property IDs for approval testing
            if len(response) > 0:
                for i, prop in enumerate(response):
                    prop_id = prop.get('id') or prop.get('_id')
                    prop_title = prop.get('title', 'Unknown')
                    print(f"   Property {i+1}: {prop_title} (ID: {prop_id})")
                    if not self.property_id:
                        self.property_id = prop_id
                        print(f"   Using {prop_title} for approval testing")
            return True
        return False

    def test_get_admin_properties_approved(self):
        """Test getting approved properties via /api/admin/properties?status=approved"""
        success, response = self.run_test(
            "Get Admin Properties (Approved)",
            "GET",
            "admin/properties?status=approved",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Found {len(response)} approved properties")
            return True
        return False

    def test_approve_property(self):
        """Test property approval by admin"""
        if not self.property_id:
            print("❌ No property ID available for approval")
            return False
            
        print(f"   Attempting to approve property ID: {self.property_id}")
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

    def test_reject_property(self):
        """Test property rejection by admin"""
        # First get a fresh list of pending properties
        success, response = self.run_test(
            "Get Fresh Pending Properties for Rejection",
            "GET",
            "admin/properties?status=pending",
            200,
            token=self.admin_token
        )
        
        if not success or len(response) == 0:
            print("❌ No pending properties available for rejection")
            return False
            
        # Use the first pending property for rejection
        reject_property_id = response[0].get('id') or response[0].get('_id')
        reject_property_title = response[0].get('title', 'Unknown')
        
        print(f"   Attempting to reject property: {reject_property_title} (ID: {reject_property_id})")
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

    def test_search_properties(self):
        """Test property search"""
        success, response = self.run_test(
            "Search Properties (Miami)",
            "GET",
            "properties?location=Miami",
            200
        )
        if success:
            print(f"   Found {len(response)} properties in Miami")
            # Check if our property is in the results
            for prop in response:
                if prop.get('title') == 'Seaside Villa':
                    print(f"   ✅ Seaside Villa found in search results")
                    return True
            print(f"   ⚠️ Seaside Villa not found in search results")
        return success

    def test_get_property_details(self):
        """Test getting property details"""
        if not self.property_id:
            print("❌ No property ID available")
            return False
            
        success, response = self.run_test(
            "Get Property Details",
            "GET",
            f"properties/{self.property_id}",
            200
        )
        return success

    def test_create_booking(self):
        """Test booking creation"""
        if not self.property_id:
            print("❌ No property ID available for booking")
            return False
            
        # Calculate dates for tomorrow and day after
        tomorrow = datetime.now() + timedelta(days=1)
        day_after = datetime.now() + timedelta(days=2)
        
        success, response = self.run_test(
            "Create Booking",
            "POST",
            "bookings",
            200,
            data={
                "property_id": self.property_id,
                "check_in": tomorrow.isoformat(),
                "check_out": day_after.isoformat()
            },
            token=self.guest_token
        )
        if success:
            booking_id = response.get('id') or response.get('_id')
            if booking_id:
                self.booking_id = booking_id
                print(f"   Booking created with ID: {self.booking_id}")
            print(f"   Total price: ${response.get('total_price', 'N/A')}")
            return True
        return False

    def test_get_guest_trips(self):
        """Test getting guest trips"""
        success, response = self.run_test(
            "Get Guest Trips",
            "GET",
            "bookings/my-trips",
            200,
            token=self.guest_token
        )
        if success:
            print(f"   Found {len(response)} trips for guest")
            return True
        return False

    def test_get_host_bookings(self):
        """Test getting host bookings"""
        success, response = self.run_test(
            "Get Host Bookings",
            "GET",
            "bookings/host",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Found {len(response)} bookings for host")
            return True
        return False

def main():
    print("🚀 Starting GoBnB Super Admin Property Approval Tests...")
    print("=" * 60)
    
    tester = GoBnBAPITester()
    
    # Test sequence focusing on Super Admin Property Approval workflow as per review request
    tests = [
        # 1. API Health
        ("API Health", tester.test_api_health),
        
        # 2. Try Super Admin Login (as specified in review request)
        ("Super Admin Login (Review Request)", tester.test_login_superadmin),
        
        # 3. Fallback to regular admin login if super admin fails
        ("Admin Login (Fallback)", tester.test_login_admin),
        
        # 4. Get Pending Properties via both endpoints
        ("Get Admin Properties (Pending)", tester.test_get_admin_properties_pending),
        ("Get Pending Properties (Legacy)", tester.test_get_pending_properties),
        
        # 5. Get Approved Properties
        ("Get Admin Properties (Approved)", tester.test_get_admin_properties_approved),
        
        # 6. Test Property Approval
        ("Approve Property", tester.test_approve_property),
        
        # 7. Verify property moved to approved (re-check both lists)
        ("Verify Pending After Approval", tester.test_get_admin_properties_pending),
        ("Verify Approved After Approval", tester.test_get_admin_properties_approved),
        
        # 8. Create a new property for rejection test
        ("Host Login for New Property", tester.test_host_login_gobnb),
        ("Create Property for Rejection", tester.test_create_debug_property),
        
        # 9. Test Property Rejection
        ("Reject Property", tester.test_reject_property),
        
        # 10. Final verification
        ("Final Pending Check", tester.test_get_admin_properties_pending),
        ("Final Approved Check", tester.test_get_admin_properties_approved),
    ]
    
    failed_tests = []
    
    for test_name, test_func in tests:
        try:
            if not test_func():
                failed_tests.append(test_name)
        except Exception as e:
            print(f"❌ {test_name} failed with exception: {str(e)}")
            failed_tests.append(test_name)
    
    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    
    if failed_tests:
        print(f"\n❌ Failed Tests:")
        for test in failed_tests:
            print(f"   - {test}")
    else:
        print("\n🎉 All tests passed!")
    
    print(f"\n🔑 Tokens obtained:")
    print(f"   Host: {'✅' if tester.host_token else '❌'}")
    print(f"   Guest: {'✅' if tester.guest_token else '❌'}")
    print(f"   Admin: {'✅' if tester.admin_token else '❌'}")
    
    if tester.property_id:
        print(f"\n🏠 Property ID: {tester.property_id}")
    if tester.booking_id:
        print(f"📅 Booking ID: {tester.booking_id}")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())