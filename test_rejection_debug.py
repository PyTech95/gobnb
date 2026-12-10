#!/usr/bin/env python3
"""
Debug property rejection issue
"""

import requests
import json

def debug_rejection():
    base_url = "https://staybooker-65.preview.emergentagent.com"
    
    # 1. Login as super admin
    print("1. Logging in as super admin...")
    admin_response = requests.post(f"{base_url}/api/auth/login", json={
        "email": "superadmin@gobnb.com",
        "password": "superadmin123"
    })
    
    if admin_response.status_code != 200:
        print(f"❌ Admin login failed: {admin_response.status_code}")
        return False
    
    admin_token = admin_response.json()['access_token']
    print(f"✅ Admin login successful")
    
    # 2. Get pending properties
    print("2. Getting pending properties...")
    pending_response = requests.get(
        f"{base_url}/api/admin/properties?status=pending",
        headers={'Authorization': f'Bearer {admin_token}'}
    )
    
    if pending_response.status_code != 200:
        print(f"❌ Failed to get pending properties: {pending_response.status_code}")
        return False
    
    pending_properties = pending_response.json()
    print(f"✅ Found {len(pending_properties)} pending properties")
    
    for i, prop in enumerate(pending_properties):
        print(f"   Property {i+1}: {prop.get('title')} - ID: {prop.get('id')} - _id: {prop.get('_id')}")
    
    if len(pending_properties) == 0:
        print("No pending properties to test rejection")
        return True
    
    # 3. Try to reject the first property
    test_property = pending_properties[0]
    property_id = test_property.get('id') or test_property.get('_id')
    
    print(f"3. Testing rejection of property: {test_property.get('title')} (ID: {property_id})")
    
    reject_response = requests.post(
        f"{base_url}/api/admin/properties/{property_id}/reject",
        headers={'Authorization': f'Bearer {admin_token}'}
    )
    
    print(f"Rejection response status: {reject_response.status_code}")
    print(f"Rejection response: {reject_response.text}")
    
    if reject_response.status_code == 200:
        print("✅ Property rejection successful")
        return True
    else:
        print("❌ Property rejection failed")
        return False

if __name__ == "__main__":
    debug_rejection()