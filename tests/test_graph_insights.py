"""NetworkX analysis of the ingredient graph: hubs, bridges, communities, pairing paths and the admin endpoint."""
import sys
from pathlib import Path

import networkx as nx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))

from engine.catalog_db import bundled_data  # noqa: E402
from engine.graph_insights import graph_insights, pairing_path  # noqa: E402
from engine.suitability import Edge, SuitabilityEngine  # noqa: E402


def make_engine(edges=None):
    data = bundled_data()
    return SuitabilityEngine(data.ingredients, data.recipes, data.edges if edges is None else edges), data


def test_structure_matches_the_stored_graph():
    engine, data = make_engine()
    report = graph_insights(engine)
    assert report["nodes"] == len(engine.catalog)
    assert report["edges"] == engine.graph.number_of_edges() == len(data.edges)
    assert 0 < report["connected_ingredients"] <= report["nodes"]
    assert 0 < report["density"] <= 1 and report["components"] >= 1
    assert -0.5 <= report["modularity"] <= 1


def test_hubs_are_sorted_by_weighted_degree():
    engine, _ = make_engine()
    report = graph_insights(engine)
    strengths = [h["strength"] for h in report["hubs"]]
    assert strengths == sorted(strengths, reverse=True) and len(report["hubs"]) == 8
    top = report["hubs"][0]["name"]
    assert top in engine.graph and engine.graph.degree(top) == report["hubs"][0]["links"]


def test_bridges_use_betweenness_centrality():
    engine, _ = make_engine()
    report = graph_insights(engine)
    values = [b["betweenness"] for b in report["bridges"]]
    assert values == sorted(values, reverse=True) and all(0 <= v <= 1 for v in values)


def test_communities_partition_the_connected_ingredients():
    engine, _ = make_engine()
    report = graph_insights(engine)
    assert len(report["communities"]) >= 2
    assert sum(c["size"] for c in report["communities"]) <= report["connected_ingredients"]
    for c in report["communities"]:
        assert 1 <= len(c["top"]) <= 6 and len(c["top"]) <= c["size"]


def test_pairing_path_follows_the_strongest_links():
    engine, _ = make_engine()
    a, b = next(iter(engine.graph.edges()))
    assert pairing_path(engine, a, b)[0] == a and pairing_path(engine, a, b)[-1] == b
    isolated = next(n for n in engine.graph if engine.graph.degree(n) == 0)
    assert pairing_path(engine, a, isolated) is None


def test_empty_graph_is_handled():
    engine, _ = make_engine(edges={})
    report = graph_insights(engine)
    assert report["edges"] == 0 and report["hubs"] == [] and report["communities"] == []


def test_small_known_graph():
    engine, _ = make_engine(edges={frozenset(("Onion", "Tomato")): Edge(1.0, "co-occurrence", "x"),
                                   frozenset(("Tomato", "Garlic")): Edge(1.0, "co-occurrence", "x"),
                                   frozenset(("Apple", "Banana")): Edge(0.7, "co-occurrence", "x")})
    report = graph_insights(engine)
    assert report["edges"] == 3 and report["connected_ingredients"] == 5 and report["components"] == 2
    assert report["hubs"][0]["name"] == "Tomato" and report["bridges"][0]["name"] == "Tomato"
    assert pairing_path(engine, "Onion", "Garlic") == ["Onion", "Tomato", "Garlic"]
    assert isinstance(nx.density(engine.graph), float)


def test_endpoint_is_admin_only_and_returns_paths(monkeypatch):
    from fastapi.testclient import TestClient
    import api.index as index
    from core import auth
    from test_auth import SECRET, URL, hs_token

    engine, data = make_engine()
    monkeypatch.setenv("SUPABASE_JWT_SECRET", SECRET)
    monkeypatch.setenv("SUPABASE_URL", URL)
    monkeypatch.setattr(index, "get_engine", lambda: (engine, data))
    client = TestClient(index.app)
    assert client.get("/api/admin/graph-insights").status_code == 401
    monkeypatch.setattr(auth, "is_admin_token", lambda token: False)
    headers = {"Authorization": f"Bearer {hs_token()}"}
    assert client.get("/api/admin/graph-insights", headers=headers).status_code == 403
    monkeypatch.setattr(auth, "is_admin_token", lambda token: True)
    body = client.get("/api/admin/graph-insights", headers=headers).json()
    assert body["edges"] == len(data.edges) and body["hubs"] and body["data_source"] == "bundled"
    a, b = next(iter(engine.graph.edges()))
    path = client.get("/api/admin/graph-insights", params={"a": a.upper(), "b": b}, headers=headers).json()["path"]
    assert path[0] == a and path[-1] == b
    assert client.get("/api/admin/graph-insights", params={"a": "Unobtainium", "b": b}, headers=headers).status_code == 422
