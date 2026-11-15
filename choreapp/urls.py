"""URL configuration for the Our Home API."""
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from chores import views


def health(_request):
    return JsonResponse({'ok': True})


urlpatterns = [
    path('', health),
    path('admin/', admin.site.urls),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/register/', views.register, name='register'),
    path('api/users/me/', views.current_user, name='current-user'),
    path('api/users/me/password/', views.change_password, name='change-password'),
    path('api/', include('chores.urls')),
]
