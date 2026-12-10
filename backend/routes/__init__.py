"""
Routes package - Modular API endpoints
"""
from .properties import router as properties_router
from .bookings import router as bookings_router
from .chat import router as chat_router
from .host import router as host_router
from .admin import router as admin_router

__all__ = [
    'properties_router',
    'bookings_router', 
    'chat_router',
    'host_router',
    'admin_router'
]
