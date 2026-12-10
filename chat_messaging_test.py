import requests
import sys
from datetime import datetime, timedelta
import json

class GoBnBChatMessagingTester:
    def __init__(self, base_url="https://staybooker-65.preview.emergentagent.com"):
        self.base_url = base_url
        self.host_token = None
        self.guest_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.property_id = None
        self.booking_id = None
        self.conversation_id = None
        self.guest_message_id = None
        self.host_message_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, token=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        if data:
            print(f"   Data: {json.dumps(data, indent=2)}")
        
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
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)}")
                    return success, response_data
                except:
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {json.dumps(error_detail, indent=2)}")
                except:
                    print(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_guest_login(self):
        """Test guest login with provided credentials"""
        success, response = self.run_test(
            "Guest Login",
            "POST",
            "auth/login",
            200,
            data={
                "email": "testguest@gobnb.com",
                "password": "guest123"
            }
        )
        if success and 'access_token' in response:
            self.guest_token = response['access_token']
            print(f"   Guest token obtained: {self.guest_token[:20]}...")
            return True
        return False

    def test_host_login(self):
        """Test host login with provided credentials"""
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

    def test_get_guest_bookings(self):
        """Test getting guest's bookings"""
        success, response = self.run_test(
            "Get Guest Bookings",
            "GET",
            "bookings/my-trips",
            200,
            token=self.guest_token
        )
        if success and len(response) > 0:
            # Use the first booking for testing
            self.booking_id = response[0].get('id')
            self.property_id = response[0].get('property_id')
            print(f"   Found {len(response)} bookings")
            print(f"   Using booking ID: {self.booking_id}")
            print(f"   Property ID: {self.property_id}")
            return True
        elif success:
            print("   No bookings found for guest")
            return False
        return False

    def test_create_conversation(self):
        """Test creating/getting conversation for booking"""
        if not self.booking_id:
            print("❌ No booking ID available for conversation")
            return False
            
        success, response = self.run_test(
            "Create/Get Conversation",
            "POST",
            "conversations",
            200,
            data={
                "booking_id": self.booking_id
            },
            token=self.guest_token
        )
        if success and 'id' in response:
            self.conversation_id = response['id']
            print(f"   Conversation ID: {self.conversation_id}")
            return True
        return False

    def test_send_guest_message(self):
        """Test sending message from guest"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Send Guest Message",
            "POST",
            "messages",
            200,
            data={
                "conversation_id": self.conversation_id,
                "content": "Hello from guest test!"
            },
            token=self.guest_token
        )
        if success and 'id' in response:
            self.guest_message_id = response['id']
            print(f"   Guest message ID: {self.guest_message_id}")
            return True
        return False

    def test_verify_guest_message_saved(self):
        """Test verifying guest message was saved"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Verify Guest Message Saved",
            "GET",
            f"messages/{self.conversation_id}",
            200,
            token=self.guest_token
        )
        if success:
            messages = response if isinstance(response, list) else []
            print(f"   Found {len(messages)} messages in conversation")
            
            # Look for our guest message
            guest_message_found = False
            for msg in messages:
                if msg.get('content') == "Hello from guest test!" and msg.get('sender_role') == 'guest':
                    guest_message_found = True
                    print(f"   ✅ Guest message found: {msg.get('content')}")
                    break
            
            if guest_message_found:
                return True
            else:
                print("   ❌ Guest message not found in conversation")
                return False
        return False

    def test_get_host_conversations(self):
        """Test getting host's conversations"""
        success, response = self.run_test(
            "Get Host Conversations",
            "GET",
            "conversations",
            200,
            token=self.host_token
        )
        if success:
            conversations = response if isinstance(response, list) else []
            print(f"   Found {len(conversations)} conversations for host")
            
            # Look for our conversation
            conversation_found = False
            for conv in conversations:
                if conv.get('id') == self.conversation_id:
                    conversation_found = True
                    print(f"   ✅ Conversation found with last message: {conv.get('last_message', 'None')}")
                    break
            
            if conversation_found:
                return True
            else:
                print("   ❌ Expected conversation not found")
                return False
        return False

    def test_verify_guest_message_visible_to_host(self):
        """Test verifying guest message is visible to host"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Verify Guest Message Visible to Host",
            "GET",
            f"messages/{self.conversation_id}",
            200,
            token=self.host_token
        )
        if success:
            messages = response if isinstance(response, list) else []
            print(f"   Host sees {len(messages)} messages in conversation")
            
            # Look for guest message
            guest_message_found = False
            for msg in messages:
                if msg.get('content') == "Hello from guest test!" and msg.get('sender_role') == 'guest':
                    guest_message_found = True
                    print(f"   ✅ Host can see guest message: {msg.get('content')}")
                    break
            
            return guest_message_found
        return False

    def test_send_host_reply(self):
        """Test sending reply from host"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Send Host Reply",
            "POST",
            "messages",
            200,
            data={
                "conversation_id": self.conversation_id,
                "content": "Hello from host test!"
            },
            token=self.host_token
        )
        if success and 'id' in response:
            self.host_message_id = response['id']
            print(f"   Host message ID: {self.host_message_id}")
            return True
        return False

    def test_verify_host_reply_saved(self):
        """Test verifying host reply was saved"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Verify Host Reply Saved",
            "GET",
            f"messages/{self.conversation_id}",
            200,
            token=self.host_token
        )
        if success:
            messages = response if isinstance(response, list) else []
            print(f"   Found {len(messages)} messages in conversation")
            
            # Look for both messages
            guest_message_found = False
            host_message_found = False
            
            for msg in messages:
                if msg.get('content') == "Hello from guest test!" and msg.get('sender_role') == 'guest':
                    guest_message_found = True
                elif msg.get('content') == "Hello from host test!" and msg.get('sender_role') == 'host':
                    host_message_found = True
            
            print(f"   Guest message found: {'✅' if guest_message_found else '❌'}")
            print(f"   Host message found: {'✅' if host_message_found else '❌'}")
            
            return guest_message_found and host_message_found
        return False

    def test_verify_sync_guest_sees_host_reply(self):
        """Test verifying guest can see host's reply (sync verification)"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Verify Sync - Guest Sees Host Reply",
            "GET",
            f"messages/{self.conversation_id}",
            200,
            token=self.guest_token
        )
        if success:
            messages = response if isinstance(response, list) else []
            print(f"   Guest sees {len(messages)} messages in conversation")
            
            # Look for both messages
            guest_message_found = False
            host_message_found = False
            
            for msg in messages:
                if msg.get('content') == "Hello from guest test!" and msg.get('sender_role') == 'guest':
                    guest_message_found = True
                    print(f"   ✅ Guest sees own message: {msg.get('content')}")
                elif msg.get('content') == "Hello from host test!" and msg.get('sender_role') == 'host':
                    host_message_found = True
                    print(f"   ✅ Guest sees host reply: {msg.get('content')}")
            
            print(f"   Both messages visible to guest: {'✅' if guest_message_found and host_message_found else '❌'}")
            
            return guest_message_found and host_message_found
        return False

    def test_conversation_metadata(self):
        """Test conversation metadata and details"""
        if not self.conversation_id:
            print("❌ No conversation ID available")
            return False
            
        success, response = self.run_test(
            "Get Conversation Details",
            "GET",
            f"conversations/{self.conversation_id}",
            200,
            token=self.guest_token
        )
        if success:
            print(f"   Conversation details:")
            print(f"   - Property: {response.get('property_name', 'N/A')}")
            print(f"   - Host: {response.get('host_name', 'N/A')}")
            print(f"   - Guest: {response.get('guest_name', 'N/A')}")
            print(f"   - Last message: {response.get('last_message', 'N/A')}")
            return True
        return False

def main():
    print("🚀 Starting GoBnB Chat/Messaging System End-to-End Tests...")
    print("=" * 70)
    
    tester = GoBnBChatMessagingTester()
    
    # Test sequence as specified in review request
    tests = [
        # 1. Authentication
        ("Guest Login", tester.test_guest_login),
        ("Host Login", tester.test_host_login),
        
        # 2. Guest Side - Send Message
        ("Get Guest Bookings", tester.test_get_guest_bookings),
        ("Create/Get Conversation", tester.test_create_conversation),
        ("Send Guest Message", tester.test_send_guest_message),
        ("Verify Guest Message Saved", tester.test_verify_guest_message_saved),
        
        # 3. Host Side - Receive and Reply
        ("Get Host Conversations", tester.test_get_host_conversations),
        ("Verify Guest Message Visible to Host", tester.test_verify_guest_message_visible_to_host),
        ("Send Host Reply", tester.test_send_host_reply),
        ("Verify Host Reply Saved", tester.test_verify_host_reply_saved),
        
        # 4. Verify Sync
        ("Verify Sync - Guest Sees Host Reply", tester.test_verify_sync_guest_sees_host_reply),
        
        # 5. Additional verification
        ("Get Conversation Details", tester.test_conversation_metadata),
    ]
    
    failed_tests = []
    critical_failures = []
    
    for test_name, test_func in tests:
        try:
            if not test_func():
                failed_tests.append(test_name)
                # Mark critical failures that break the flow
                if test_name in ["Guest Login", "Host Login", "Get Guest Bookings", "Create/Get Conversation"]:
                    critical_failures.append(test_name)
        except Exception as e:
            print(f"❌ {test_name} failed with exception: {str(e)}")
            failed_tests.append(test_name)
            if test_name in ["Guest Login", "Host Login", "Get Guest Bookings", "Create/Get Conversation"]:
                critical_failures.append(test_name)
    
    # Print final results
    print("\n" + "=" * 70)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    
    if failed_tests:
        print(f"\n❌ Failed Tests:")
        for test in failed_tests:
            status = " (CRITICAL)" if test in critical_failures else ""
            print(f"   - {test}{status}")
    else:
        print("\n🎉 All tests passed!")
    
    print(f"\n🔑 Authentication Status:")
    print(f"   Guest: {'✅' if tester.guest_token else '❌'}")
    print(f"   Host: {'✅' if tester.host_token else '❌'}")
    
    if tester.booking_id:
        print(f"\n📅 Test Data:")
        print(f"   Booking ID: {tester.booking_id}")
        print(f"   Property ID: {tester.property_id}")
        print(f"   Conversation ID: {tester.conversation_id}")
        print(f"   Guest Message ID: {tester.guest_message_id}")
        print(f"   Host Message ID: {tester.host_message_id}")
    
    # Summary of expected results
    print(f"\n📋 Expected Results Summary:")
    print(f"   ✅ All API calls should return 200")
    print(f"   ✅ Messages should be properly stored and retrieved")
    print(f"   ✅ Both parties should see each other's messages")
    
    if critical_failures:
        print(f"\n🚨 CRITICAL FAILURES DETECTED:")
        print(f"   The following critical components are not working:")
        for failure in critical_failures:
            print(f"   - {failure}")
        print(f"   These failures prevent the messaging system from functioning.")
    
    return 0 if len(critical_failures) == 0 else 1

if __name__ == "__main__":
    sys.exit(main())