"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Spot } from "@/types";
import {
  DEFAULT_ITINERARY,
  loadTripsStore,
  saveTripsStore,
  TRANSPORT_ORDER,
  type DayPlan,
  type TransportMode,
  type TripLeg,
  type TripsStore,
} from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";
import CityChainMap from "@/components/CityChainMap";

interface RoutePageClientProps {
  initialSpots: Spot[];
}

export default function RoutePageClient({ initialSpots }: RoutePageClientProps) {
  const router = useRouter();
  const [tripsStore, setTripsStore] = useState<TripsStore | null>(null);
  const [itinerary, setItinerary] = useState<DayPlan[]>(DEFAULT_ITINERARY);
  const [tripRoute, setTripRoute] = useState<TripLeg[]>([]);

  useEffect(() => {
    const knownCities = Array.from(new Set(initialSpots.map((s) => s.city)));
    const syncFromStorage = () => {
      const store = loadTripsStore(knownCities);
      setTripsStore(store);
      const active = store.trips.find((t) => t.id === store.activeTripId) ?? store.trips[0];
      if (active) {
        setItinerary(active.days);
        setTripRoute(active.tripRoute);
      }
    };
    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("focus", syncFromStorage);
    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("focus", syncFromStorage);
    };
  }, [initialSpots]);

  const allSpotsById = useMemo(() => {
    const m: Record<string, Spot> = {};
    for (const s of initialSpots) m[s.id] = s;
    return m;
  }, [initialSpots]);

  const allPlannedSpots = useMemo(() => {
    const result: Spot[] = [];
    const seen = new Set<string>();
    for (const d of itinerary) {
      for (const id of d.spotIds) {
        if (seen.has(id)) continue;
        const sp = allSpotsById[id];
        if (sp) {
          seen.add(id);
          result.push(sp);
        }
      }
    }
    return result;
  }, [itinerary, allSpotsById]);

  const connectedCityNodes = useMemo<ConnectedCityNode[]>(() => {
    const map = new Map<string, ConnectedCityNode>();
    const order: string[] = [];
    const transportByCity = new Map<string, TransportMode | undefined>();
    for (const leg of tripRoute) {
      transportByCity.set(leg.city, leg.transportToNext);
    }

    const ensureCity = (city: string, country: string) => {
      if (!map.has(city)) {
        map.set(city, {
          city,
          country,
          dayLabels: [],
          spotCount: 0,
          transportToNext: transportByCity.get(city),
        });
        order.push(city);
      }
      return map.get(city)!;
    };

    for (const d of itinerary) {
      for (const id of d.spotIds) {
        const sp = allSpotsById[id];
        if (!sp) continue;
        const node = ensureCity(sp.city, sp.country || "기타");
        node.spotCount += 1;
        if (!node.dayLabels.includes(d.label)) {
          node.dayLabels.push(d.label);
        }
      }
    }
    for (const leg of tripRoute) {
      ensureCity(leg.city, leg.country);
    }
    return order.map((c) => map.get(c)!);
  }, [itinerary, allSpotsById, tripRoute]);

  const handleCycleTransport = (city: string) => {
    setTripRoute((prev) => {
      const targetNode = connectedCityNodes.find((c) => c.city === city);
      const exists = prev.some((l) => l.city === city);
      const base = exists
        ? prev
        : [...prev, { city, country: targetNode?.country ?? "기타" }];
      const next = base.map((leg) => {
        if (leg.city !== city) return leg;
        const curr: TransportMode = leg.transportToNext ?? "train";
        const idx = TRANSPORT_ORDER.indexOf(curr);
        return { ...leg, transportToNext: TRANSPORT_ORDER[(idx + 1) % TRANSPORT_ORDER.length] };
      });
      if (tripsStore) {
        const nextStore: TripsStore = {
          activeTripId: tripsStore.activeTripId,
          trips: tripsStore.trips.map((t) =>
            t.id === tripsStore.activeTripId ? { ...t, tripRoute: next } : t
          ),
        };
        setTripsStore(nextStore);
        saveTripsStore(nextStore);
      }
      return next;
    });
  };

  const firstCity = connectedCityNodes[0]?.city ?? "런던";

  return (
    <div className="h-screen w-screen overflow-hidden">
      <CityChainMap
        connectedCities={connectedCityNodes}
        allPlannedSpots={allPlannedSpots}
        activeCity={firstCity}
        onSelectCity={(city) => router.push(`/?city=${encodeURIComponent(city)}`)}
        onSelectSpot={(spot) =>
          router.push(`/?city=${encodeURIComponent(spot.city)}&spot=${encodeURIComponent(spot.id)}`)
        }
        onCycleTransport={handleCycleTransport}
        onOpenWorldMap={() => router.push("/?view=world")}
        onOpenDetailMap={() => router.push(`/?city=${encodeURIComponent(firstCity)}`)}
      />
    </div>
  );
}
