from django.contrib import admin

from .models import Completion, Floor, Household, Member, Room, Task


@admin.register(Household)
class HouseholdAdmin(admin.ModelAdmin):
    list_display = ('name', 'invite_code', 'created_at')


@admin.register(Member)
class MemberAdmin(admin.ModelAdmin):
    list_display = ('name', 'household', 'role', 'user')
    list_filter = ('household',)


@admin.register(Floor)
class FloorAdmin(admin.ModelAdmin):
    list_display = ('name', 'household', 'sort_order')


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = ('name', 'household', 'floor')
    list_filter = ('household',)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ('name', 'type', 'room', 'household', 'archived')
    list_filter = ('household', 'type', 'archived')


@admin.register(Completion)
class CompletionAdmin(admin.ModelAdmin):
    list_display = ('task', 'member', 'completed_at', 'minutes')
    list_filter = ('member__household',)
