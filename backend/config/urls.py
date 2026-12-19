from django.contrib import admin
from django.urls import path
from tournament import views, control

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/staff/csrf/", control.CsrfView.as_view()),
    path("api/v1/staff/login/", control.LoginView.as_view()),
    path("api/v1/staff/logout/", control.LogoutView.as_view()),
    path("api/v1/staff/session/", control.SessionView.as_view()),
    path("api/v1/staff/qualification/", control.QualificationView.as_view()),
    path("api/v1/staff/dashboard/", control.DashboardView.as_view()),
    path("api/v1/staff/revisions/", control.RevisionsView.as_view()),
    path("api/v1/staff/revisions/<int:pk>/<str:action>/", control.RevisionActionView.as_view()),
    path("api/v1/staff/matches/<int:pk>/live/", control.LiveScoreView.as_view()),
    path("api/v1/staff/<str:resource>/", control.ResourcesView.as_view()),
    path("api/v1/staff/<str:resource>/<int:pk>/", control.ResourcesView.as_view()),
    path("api/v1/editions/", views.editions),
    path("api/v1/editions/<slug:slug>/", views.edition_resource),
    path("api/v1/editions/<slug:slug>/<str:resource>/", views.edition_resource),
    path("api/v1/editions/<slug:slug>/<str:resource>/<int:pk>/", views.edition_resource),
    path("api/health/", views.health),
    path("api/tournament/", views.tournament),
    path("api/tournament/revision/", views.tournament_revision),
]
