import first from "@/assets/stylist-0.jpg.asset.json";
import second from "@/assets/stylist-1.jpg.asset.json";
import third from "@/assets/stylist-2.jpg.asset.json";
import fourth from "@/assets/stylist-3.jpg.asset.json";
export const services = ["All", "Cut", "Color", "Perm", "Beard"] as const;
export type ServiceFilter = (typeof services)[number];
export const barbers = [
  {
    name: "Alex Morgan",
    shop: "The Modern Barber",
    location: "Brooklyn, NY",
    services: ["Cut", "Beard"],
    rating: "4.9",
    reviews: 128,
    price: 35,
    image: first.url,
  },
  {
    name: "Sophie Laurent",
    shop: "Atelier Hair Studio",
    location: "Manhattan, NY",
    services: ["Cut", "Color", "Perm"],
    rating: "4.9",
    reviews: 96,
    price: 45,
    image: second.url,
  },
  {
    name: "Daniel Kim",
    shop: "Studio Nine",
    location: "Queens, NY",
    services: ["Cut", "Color"],
    rating: "4.8",
    reviews: 112,
    price: 30,
    image: third.url,
  },
  {
    name: "Marcus Reed",
    shop: "The Gentlemen’s Club",
    location: "Brooklyn, NY",
    services: ["Cut", "Beard"],
    rating: "5.0",
    reviews: 84,
    price: 40,
    image: fourth.url,
  },
];
export function filterBarbers(service: ServiceFilter, search: string) {
  const query = search.trim().toLowerCase();
  return barbers.filter(
    (barber) =>
      (service === "All" || barber.services.includes(service)) &&
      [barber.name, barber.shop, barber.location, ...barber.services]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
}
