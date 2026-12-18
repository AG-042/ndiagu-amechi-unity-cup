from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import Edition, Player
from .selectors import overview, public_edition


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok"})


@api_view(["GET"])
@permission_classes([AllowAny])
def tournament(request):
    edition = public_edition(request.query_params.get("edition"))
    if edition is None:
        return Response({"detail": "No published edition found."}, status=404)
    return Response(overview(edition))


@api_view(["GET"])
@permission_classes([AllowAny])
def tournament_revision(request):
    edition = public_edition(request.query_params.get("edition"))
    headers = {"Cache-Control": "no-store"}
    if edition is None:
        return Response({"detail": "No published edition found."}, status=404, headers=headers)
    return Response({"data_revision": edition.data_revision}, headers=headers)


@api_view(["GET"])
@permission_classes([AllowAny])
def editions(request):
    return Response(list(Edition.objects.filter(published=True).order_by("-is_active", "-pk").values("id", "name", "slug", "is_active")))


@api_view(["GET"])
@permission_classes([AllowAny])
def edition_resource(request, slug, resource=None, pk=None):
    edition = get_object_or_404(Edition, published=True, slug=slug)
    data = overview(edition)
    if resource is None:
        return Response(data)
    if resource not in ("matches", "teams", "news"):
        return Response({"detail": "Not found."}, status=404)
    items = data[resource]
    if pk is None:
        return Response(items)
    item = next((item for item in items if item["id"] == pk), None)
    if item is None:
        return Response({"detail": "Not found."}, status=404)
    if resource == "teams":
        item = dict(item, roster=list(Player.objects.filter(team_id=pk, published=True).values("id", "name", "is_keeper")), matches=[m for m in data["matches"] if pk in (m["home_id"], m["away_id"])])
    return Response(item)
