#!/usr/bin/env python3
"""
Test the property approval fix
"""

import requests
import json

def test_approval_fix():
    base_url = "https://staybooker-65.preview.emergentagent.com"
    
    # 1. Login as host
    print("1. Logging in as host...")
    host_response = requests.post(f"{base_url}/api/auth/login", json={
        "email": "host@gobnb.com",
        "password": "host123"
    })
    
    if host_response.status_code != 200:
        print(f"❌ Host login failed: {host_response.status_code}")
        return False
    
    host_token = host_response.json()['access_token']
    print(f"✅ Host login successful")
    
    # 2. Create a test property
    print("2. Creating test property...")
    property_data = {
        "title": "Approval Test Villa",
        "description": "Testing approval fix",
        "property_type": "Villa",
        "location": "Test Location",
        "price_per_night": 5000,
        "max_guests": 4,
        "bedrooms": 2,
        "bathrooms": 1,
        "amenities": ["WiFi"],
        "images": ["https://example.com/test.jpg"]
    }
    
    create_response = requests.post(
        f"{base_url}/api/host/properties",
        json=property_data,
        headers={'Authorization': f'Bearer {host_token}'}
    )
    
    if create_response.status_code != 200:
        print(f"❌ Property creation failed: {create_response.status_code}")
        return False
    
    property_id = create_response.json()['id']
    print(f"✅ Property created with ID: {property_id}")
    
    # 3. Login as super admin
    print("3. Logging in as super admin...")
    admin_response = requests.post(f"{base_url}/api/auth/login", json={
        "email": "superadmin@gobnb.com",
        "password": "superadmin123"
    })
    
    if admin_response.status_code != 200:
        print(f"❌ Admin login failed: {admin_response.status_code}")
        return False
    
    admin_token = admin_response.json()['access_token']
    print(f"✅ Admin login successful")
    
    # 4. Test property approval
    print("4. Testing property approval...")
    approve_response = requests.post(
        f"{base_url}/api/admin/properties/{property_id}/approve",
        headers={'Authorization': f'Bearer {admin_token}'}
    )
    
    if approve_response.status_code != 200:
        print(f"❌ Property approval failed: {approve_response.status_code}")
        print(f"Response: {approve_response.text}")
        return False
    
    print(f"✅ Property approval successful: {approve_response.json()}")
    
    # 5. Verify property is now approved
    print("5. Verifying property is approved...")
    approved_response = requests.get(
        f"{base_url}/api/admin/properties?status=approved",
        headers={'Authorization': f'Bearer {admin_token}'}
    )
    
    if approved_response.status_code == 200:
        approved_properties = approved_response.json()
        for prop in approved_properties:
            if prop.get('title') == 'Approval Test Villa':
                print(f"✅ Property found in approved list")
                return True
        print(f"⚠️ Property not found in approved list")
    
    return False

if __name__ == "__main__":
    success = test_approval_fix()
    print(f"\nTest {'PASSED' if success else 'FAILED'}")