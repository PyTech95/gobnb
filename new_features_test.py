import requests
import sys
from datetime import datetime, timedelta
import json

class GoBnBNewFeaturesAPITester:
    def __init__(self, base_url="https://staybooker-65.preview.emergentagent.com"):
        self.base_url = base_url
        self.host_token = None
        self.admin_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.property_id = None
        self.booking_id = None
        self.partner_id = None
        self.sub_admin_id = None
        self.ota_connection_id = None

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
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)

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

    def test_host_login(self):
        """Test host login with credentials from review request"""
        success, response = self.run_test(
            "Host Login",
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

    def test_admin_login(self):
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

    # ==================== CHAT SYSTEM TESTS ====================
    
    def test_get_conversations(self):
        """Test GET /api/chat/conversations - List conversations"""
        success, response = self.run_test(
            "Get Chat Conversations",
            "GET",
            "chat/conversations",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Found {len(response)} conversations")
            if len(response) > 0:
                self.partner_id = response[0].get('partner_id')
                print(f"   First conversation partner ID: {self.partner_id}")
        return success

    def test_send_message(self):
        """Test POST /api/chat/messages - Send a test message"""
        # Use admin as partner if no partner found from conversations
        if not self.partner_id:
            # Get admin user ID by creating a dummy conversation
            self.partner_id = "admin_user_id"  # This would be the actual admin user ID
        
        success, response = self.run_test(
            "Send Chat Message",
            "POST",
            "chat/messages",
            200,
            data={
                "content": "Hello, this is a test message from the host!",
                "receiver_id": self.partner_id,
                "booking_id": self.booking_id
            },
            token=self.host_token
        )
        if success:
            print(f"   Message sent successfully: {response}")
        return success

    def test_get_messages(self):
        """Test GET /api/chat/messages/{partner_id} - Get messages in conversation"""
        if not self.partner_id:
            print("   No partner ID available, skipping message retrieval test")
            return True
            
        success, response = self.run_test(
            "Get Chat Messages",
            "GET",
            f"chat/messages/{self.partner_id}",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Retrieved {len(response)} messages")
        return success

    # ==================== DISPUTES SYSTEM TESTS ====================
    
    def test_get_user_disputes(self):
        """Test GET /api/disputes - Get user disputes"""
        success, response = self.run_test(
            "Get User Disputes",
            "GET",
            "disputes",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Found {len(response)} disputes for user")
        return success

    def test_get_admin_disputes(self):
        """Test GET /api/admin/disputes - Get all disputes (admin)"""
        success, response = self.run_test(
            "Get Admin Disputes",
            "GET",
            "admin/disputes",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Found {len(response)} total disputes")
        return success

    def test_create_dispute(self):
        """Test POST /api/disputes - Create a test dispute"""
        # First, we need a booking ID - let's get existing bookings or create one
        if not self.booking_id:
            # Try to get existing bookings first
            success, bookings = self.run_test(
                "Get Host Bookings for Dispute",
                "GET",
                "bookings/host",
                200,
                token=self.host_token
            )
            if success and len(bookings) > 0:
                self.booking_id = bookings[0].get('id') or bookings[0].get('_id')
                print(f"   Using existing booking ID: {self.booking_id}")
            else:
                print("   No existing bookings found, cannot create dispute")
                return False
        
        success, response = self.run_test(
            "Create Dispute",
            "POST",
            "disputes",
            200,
            data={
                "booking_id": self.booking_id,
                "title": "Test Dispute - Property Issues",
                "description": "This is a test dispute created during API testing. The property had some issues that need to be resolved.",
                "dispute_type": "refund"
            },
            token=self.host_token
        )
        if success:
            print(f"   Dispute created successfully: {response}")
        return success

    # ==================== SUB-ADMIN MANAGEMENT TESTS ====================
    
    def test_get_sub_admins(self):
        """Test GET /api/admin/sub-admins - List sub-admins"""
        success, response = self.run_test(
            "Get Sub-Admins",
            "GET",
            "admin/sub-admins",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Found {len(response)} sub-admins")
        return success

    def test_create_sub_admin(self):
        """Test POST /api/admin/sub-admins - Create a test sub-admin"""
        success, response = self.run_test(
            "Create Sub-Admin",
            "POST",
            "admin/sub-admins",
            200,
            data={
                "name": "Test Manager",
                "email": "manager@gobnb.com",
                "password": "manager123",
                "permissions": ["property_approval", "host_management"]
            },
            token=self.admin_token
        )
        if success:
            self.sub_admin_id = response.get('id')
            print(f"   Sub-admin created with ID: {self.sub_admin_id}")
        return success

    def test_delete_sub_admin(self):
        """Test DELETE /api/admin/sub-admins/{id} - Delete the test sub-admin"""
        if not self.sub_admin_id:
            print("   No sub-admin ID available, skipping deletion test")
            return True
            
        success, response = self.run_test(
            "Delete Sub-Admin",
            "DELETE",
            f"admin/sub-admins/{self.sub_admin_id}",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Sub-admin deleted successfully: {response}")
        return success

    # ==================== REPORTS & ANALYTICS TESTS ====================
    
    def test_get_reports_overview(self):
        """Test GET /api/admin/reports/overview - Get full analytics data"""
        success, response = self.run_test(
            "Get Reports Overview",
            "GET",
            "admin/reports/overview",
            200,
            token=self.admin_token
        )
        if success:
            print(f"   Analytics data retrieved:")
            print(f"     Total Users: {response.get('total_users', 'N/A')}")
            print(f"     Total Properties: {response.get('total_properties', 'N/A')}")
            print(f"     Total Bookings: {response.get('total_bookings', 'N/A')}")
            print(f"     Total Revenue: ${response.get('total_revenue', 'N/A')}")
        return success

    # ==================== OTA SYNC TESTS ====================
    
    def test_get_ota_connections(self):
        """Test GET /api/host/ota-connections - List OTA connections"""
        success, response = self.run_test(
            "Get OTA Connections",
            "GET",
            "host/ota-connections",
            200,
            token=self.host_token
        )
        if success:
            print(f"   Found {len(response)} OTA connections")
        return success

    def test_create_ota_connection(self):
        """Test POST /api/host/ota-connections - Create a test connection"""
        # First get a valid property ID
        if not self.property_id:
            success, properties = self.run_test(
                "Get Host Properties for OTA",
                "GET",
                "host/properties",
                200,
                token=self.host_token
            )
            if success and len(properties) > 0:
                self.property_id = properties[0].get('id') or properties[0].get('_id')
                print(f"   Using property ID: {self.property_id}")
            else:
                print("   No properties found, cannot create OTA connection")
                return False
        
        success, response = self.run_test(
            "Create OTA Connection",
            "POST",
            "host/ota-connections",
            200,
            data={
                "platform": "airbnb",
                "property_id": self.property_id,
                "connection_type": "ical",
                "ical_url": "https://airbnb.com/calendar/test.ics"
            },
            token=self.host_token
        )
        if success:
            self.ota_connection_id = response.get('id')
            print(f"   OTA connection created with ID: {self.ota_connection_id}")
        return success

    def test_sync_ota_connection(self):
        """Test POST /api/host/ota-connections/{id}/sync - Sync the connection"""
        if not self.ota_connection_id:
            print("   No OTA connection ID available, skipping sync test")
            return True
            
        success, response = self.run_test(
            "Sync OTA Connection",
            "POST",
            f"host/ota-connections/{self.ota_connection_id}/sync",
            200,
            token=self.host_token
        )
        if success:
            print(f"   OTA connection synced successfully: {response}")
        return success

    def test_delete_ota_connection(self):
        """Test DELETE /api/host/ota-connections/{id} - Delete the connection"""
        if not self.ota_connection_id:
            print("   No OTA connection ID available, skipping deletion test")
            return True
            
        success, response = self.run_test(
            "Delete OTA Connection",
            "DELETE",
            f"host/ota-connections/{self.ota_connection_id}",
            200,
            token=self.host_token
        )
        if success:
            print(f"   OTA connection deleted successfully: {response}")
        return success

def main():
    print("🚀 Starting GoBnB New Features API Tests...")
    print("Testing: Chat System, Disputes, Sub-Admin Management, Reports & Analytics, OTA Sync")
    print("=" * 80)
    
    tester = GoBnBNewFeaturesAPITester()
    
    # Test sequence for all new features
    tests = [
        # Authentication
        ("Host Login", tester.test_host_login),
        ("Super Admin Login", tester.test_admin_login),
        
        # Chat System APIs
        ("Get Chat Conversations", tester.test_get_conversations),
        ("Send Chat Message", tester.test_send_message),
        ("Get Chat Messages", tester.test_get_messages),
        
        # Disputes System APIs
        ("Get User Disputes", tester.test_get_user_disputes),
        ("Get Admin Disputes", tester.test_get_admin_disputes),
        ("Create Dispute", tester.test_create_dispute),
        
        # Sub-Admin Management APIs
        ("Get Sub-Admins", tester.test_get_sub_admins),
        ("Create Sub-Admin", tester.test_create_sub_admin),
        ("Delete Sub-Admin", tester.test_delete_sub_admin),
        
        # Reports & Analytics APIs
        ("Get Reports Overview", tester.test_get_reports_overview),
        
        # OTA Sync APIs
        ("Get OTA Connections", tester.test_get_ota_connections),
        ("Create OTA Connection", tester.test_create_ota_connection),
        ("Sync OTA Connection", tester.test_sync_ota_connection),
        ("Delete OTA Connection", tester.test_delete_ota_connection),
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
    print("\n" + "=" * 60)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    
    if failed_tests:
        print(f"\n❌ Failed Tests:")
        for test in failed_tests:
            print(f"   - {test}")
    else:
        print("\n🎉 All tests passed!")
    
    print(f"\n🔑 Tokens obtained:")
    print(f"   Host: {'✅' if tester.host_token else '❌'}")
    print(f"   Admin: {'✅' if tester.admin_token else '❌'}")
    
    if tester.property_id:
        print(f"\n🏠 Property ID: {tester.property_id}")
    if tester.booking_id:
        print(f"📅 Booking ID: {tester.booking_id}")
    if tester.sub_admin_id:
        print(f"👤 Sub-Admin ID: {tester.sub_admin_id}")
    if tester.ota_connection_id:
        print(f"🔗 OTA Connection ID: {tester.ota_connection_id}")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())