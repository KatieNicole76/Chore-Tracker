from django.urls import path

from . import views

urlpatterns = [
    path('household/', views.household, name='household'),
    path('household/reset-sample/', views.reset_sample, name='reset-sample'),
    path('members/', views.add_member, name='member-add'),
    path('members/<str:pk>/', views.update_member, name='member-update'),
    path('floors/', views.add_floor, name='floor-add'),
    path('rooms/<str:pk>/', views.room, name='room'),
    path('tasks/<str:pk>/', views.task, name='task'),
    path('tasks/<str:pk>/toggle/', views.toggle_task, name='task-toggle'),
    path('tasks/<str:pk>/log/', views.log_task, name='task-log'),
    path('completions/<str:pk>/', views.update_completion, name='completion-update'),
]
