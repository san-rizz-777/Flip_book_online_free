"""Custom DRF throttle classes for login and event endpoints."""

from rest_framework.throttling import AnonRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = "login"


class EventRateThrottle(AnonRateThrottle):
    scope = "event"
