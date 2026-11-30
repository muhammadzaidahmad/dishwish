"""Network analysis of the ingredient compatibility graph with NetworkX (read-only; it never changes ranking).

- Hubs: weighted degree (sum of edge weights), the ingredients that pair with the most others.
- Bridges: betweenness centrality on edge distances (1.5 - weight), ingredients that link different kinds of dishes.
- Communities: greedy modularity communities, groups of ingredients that are mostly used together.
- Structure: connected ingredients, edges, density, connected components and the modularity of the grouping.
"""
from __future__ import annotations

import networkx as nx
from networkx.algorithms import community as nx_comm

from .suitability import SuitabilityEngine


def _core(graph: nx.Graph) -> nx.Graph:
    """Ingredients that have at least one stored edge, with a distance for path-based measures."""
    core = nx.Graph(graph.subgraph([n for n in graph if graph.degree(n) > 0]))
    for _, _, d in core.edges(data=True):
        d["distance"] = round(1.5 - float(d["weight"]), 4)
    return core


def graph_insights(engine: SuitabilityEngine, top: int = 8) -> dict:
    graph = engine.graph
    core = _core(graph)
    if core.number_of_edges() == 0:
        return {"nodes": graph.number_of_nodes(), "connected_ingredients": 0, "edges": 0, "density": 0.0, "components": 0,
                "modularity": None, "hubs": [], "bridges": [], "communities": []}
    strength = dict(core.degree(weight="weight"))
    degree = dict(core.degree())
    hubs = sorted(core, key=lambda n: (-strength[n], n))[:top]
    between = nx.betweenness_centrality(core, weight="distance", normalized=True)
    bridges = sorted(core, key=lambda n: (-between[n], n))[:top]
    groups = nx_comm.greedy_modularity_communities(core, weight="weight")
    groups = sorted(groups, key=lambda c: (-len(c), min(c)))
    return {
        "nodes": graph.number_of_nodes(),
        "connected_ingredients": core.number_of_nodes(),
        "edges": core.number_of_edges(),
        "density": round(nx.density(core), 4),
        "components": nx.number_connected_components(core),
        "modularity": round(nx_comm.modularity(core, groups, weight="weight"), 3),
        "hubs": [{"name": n, "links": degree[n], "strength": round(strength[n], 2)} for n in hubs],
        "bridges": [{"name": n, "betweenness": round(between[n], 3)} for n in bridges],
        "communities": [{"size": len(c), "top": sorted(c, key=lambda n: (-strength[n], n))[:6]} for c in groups if len(c) > 1],
    }


def pairing_path(engine: SuitabilityEngine, a: str, b: str) -> list[str] | None:
    """Strongest chain of pairings between two ingredients (shortest path on distance), or None."""
    core = _core(engine.graph)
    if a not in core or b not in core:
        return None
    try:
        return nx.shortest_path(core, a, b, weight="distance")
    except nx.NetworkXNoPath:
        return None
