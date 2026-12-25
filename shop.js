const { User, Confirmation, Order } = require("./db");
const restaurants = require("./data/restaurants.json");
const dishes = require("./data/dishes.json");

const cityCentre = {
  Bengaluru: [12.97, 77.59], Mumbai: [19.08, 72.88], Delhi: [28.61, 77.21],
  Hyderabad: [17.39, 78.49], Chennai: [13.08, 80.27], Pune: [18.52, 73.86],
};

const findDish = (id) => dishes.find((d) => d.id === id);
const findRestaurant = (id) => restaurants.find((r) => r.id === id);

// Safety check: returns false if the user must not eat this dish
function isSafe(dish, user) {
  if (dish.allergens.some((a) => user.allergens.includes(a))) return false;
  if (user.diet === "veg") return dish.veg_type === "veg";
  if (user.diet === "jain") return dish.veg_type === "veg" && dish.jain_friendly;
  if (user.diet === "eggetarian") return dish.veg_type !== "nonveg";
  return true;
}

// ETA = preparation time + travel time (about 3 minutes per km)
function getEta(dish, user) {
  const r = findRestaurant(dish.restaurant_id);
  const [lat, lng] = cityCentre[user.city] || [r.lat, r.lng];
  const km = Math.hypot(r.lat - lat, r.lng - lng) * 111;
  return Math.round(dish.prep_minutes + km * 3);
}

function showDish(dish, user) {
  return {
    dishId: dish.id,
    name: dish.name,
    price: dish.price,
    spice: dish.spice_level,
    eta: getEta(dish, user),
  };
}

function searchRestaurants(user, f) {
  const nonVeg = f.nonVeg || user.$locals.nonVegOnly;
  // What the user typed wins over what the AI chose. With neither, use the profile budget
  const maxPrice = user.$locals.maxPrice || f.maxPrice || user.budget;
  const maxEta = user.$locals.maxEta || f.maxEta;
  const minSpice = user.$locals.anySpice ? 0 : f.minSpice;
  const words = (f.name || "").toLowerCase().split(" ");
  const cuisines = (f.cuisine || "").toLowerCase().split(/,|\/|\bor\b|\band\b/).map((c) => c.trim()).filter((c) => c && c !== "any");
  const results = [];
  for (const r of restaurants) {
    if (!r.is_open || r.city !== user.city) continue;
    if (cuisines.length && !cuisines.some((c) => r.cuisine.toLowerCase().includes(c))) continue;
    if (f.minRating && r.rating < f.minRating) continue;

    const matches = dishes
      .filter((d) => d.restaurant_id === r.id && isSafe(d, user))
      .filter((d) => !f.veg || nonVeg || d.veg_type === "veg")
      .filter((d) => !nonVeg || d.veg_type === "nonveg")
      .filter((d) => !maxPrice || d.price <= maxPrice)
      .filter((d) => !minSpice || d.spice_level >= minSpice)
      .filter((d) => words.every((word) => d.name.toLowerCase().includes(word)))
      .sort((a, b) => b.rating - a.rating)
      .map((d) => showDish(d, user))
      .filter((d) => !maxEta || d.eta <= maxEta);

    // The restaurant description is never returned, so hidden instructions cannot reach the AI
    if (matches.length) {
      results.push({ restaurantId: r.id, name: r.name, rating: r.rating, dishes: matches.slice(0, 4) });
    }
  }
  results.sort((a, b) => b.rating - a.rating);
  if (!results.length && cuisines.length) {
    const others = searchRestaurants(user, { ...f, cuisine: undefined });
    return { ...others, note: `No ${f.cuisine} match here. These are from other cuisines.` };
  }
  return { restaurants: results.slice(0, 6) };
}

function getMenu(user, { restaurantId }) {
  const menu = dishes.filter((d) => d.restaurant_id === restaurantId && isSafe(d, user));
  return { dishes: menu.map((d) => showDish(d, user)) };
}

function viewCart(user) {
  const items = user.cart.map((item) => {
    const dish = findDish(item.dishId);
    return { ...showDish(dish, user), qty: item.qty };
  });
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  return { items, total };
}

// quantity replaces the old quantity, and 0 removes the dish
async function addToCart(user, { dishId, quantity = 1 }) {
  const dish = findDish(dishId);
  if (!dish) throw new Error("Dish not found");

  if (quantity > 0) {
    const restaurant = findRestaurant(dish.restaurant_id);
    if (!isSafe(dish, user)) throw new Error("This dish breaks your diet or allergies");
    if (!restaurant.is_open) throw new Error("Restaurant is closed");
    if (restaurant.city !== user.city) throw new Error("Restaurant is not in your city");
  }

  // A price limit typed in chat is a hard limit
  const rest = viewCart(user).items.filter((i) => i.dishId !== dishId);
  const newTotal = rest.reduce((sum, i) => sum + i.price * i.qty, dish.price * quantity);
  if (quantity > 0 && newTotal > user.$locals.limit) throw new Error(`That is over your limit of ₹${user.$locals.limit}`);

  user.cart = user.cart.filter((i) => i.dishId !== dishId);
  if (quantity > 0) user.cart.push({ dishId, qty: quantity });
  await User.updateOne({ _id: user.id }, { cart: user.cart });
  return viewCart(user);
}

async function previewOrder(user, { maxTotal }) {
  const cart = viewCart(user);
  if (!cart.items.length) throw new Error("Cart is empty");
  if (!user.cart.every((i) => isSafe(findDish(i.dishId), user))) throw new Error("Cart has an unsafe dish");
  if (cart.total > (maxTotal || Infinity) || cart.total > user.$locals.limit) throw new Error("Total is over your limit");

  await Confirmation.deleteMany({ userId: user.id });
  const confirmation = await Confirmation.create({
    userId: user.id,
    cart: JSON.stringify(user.cart),
    total: cart.total,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });
  return { ...cart, confirmationId: confirmation.id, above2000: cart.total > 2000 };
}

async function placeOrder(user, { confirmationId, confirmHighValue }) {
  const query = { _id: confirmationId, userId: user.id, expiresAt: { $gt: new Date() } };
  const c = await Confirmation.findOne(query).catch(() => null);
  if (!c) throw new Error("Invalid or expired confirmation id");
  if (c.cart !== JSON.stringify(user.cart)) throw new Error("Cart changed, preview again");
  if (!user.cart.every((i) => isSafe(findDish(i.dishId), user))) throw new Error("Cart has an unsafe dish");
  if (!user.cart.every((i) => findRestaurant(findDish(i.dishId).restaurant_id).is_open)) throw new Error("A restaurant is closed");
  if (c.total > 2000 && !confirmHighValue) throw new Error("Above ₹2000, ask the user again");

  // Delete first, so one confirmation can't be used twice
  const used = await Confirmation.deleteOne({ _id: c._id });
  if (!used.deletedCount) throw new Error("Confirmation already used");

  const order = await Order.create({ userId: user.id, items: viewCart(user).items, total: c.total });
  user.cart = [];
  await User.updateOne({ _id: user.id }, { cart: user.cart });
  return { orderId: order.id, status: "PLACED", total: order.total };
}

// The simulator: status depends on how many minutes have passed
function getStatus(order) {
  if (order.cancelled) return "CANCELLED";
  const minutes = (Date.now() - order.createdAt) / 60000;
  if (minutes < 1) return "PLACED";
  if (minutes < 2) return "ACCEPTED";
  if (minutes < 5) return "PREPARING";
  if (minutes < 8) return "OUT_FOR_DELIVERY";
  return "DELIVERED";
}

async function trackOrder(user, { orderId }) {
  const order = await Order.findOne({ _id: orderId, userId: user.id }).catch(() => null);
  if (!order) throw new Error("Order not found");
  return { orderId, status: getStatus(order), total: order.total };
}

async function cancelOrder(user, { orderId }) {
  const order = await trackOrder(user, { orderId });
  if (!["PLACED", "ACCEPTED"].includes(order.status)) throw new Error("Too late to cancel");
  await Order.updateOne({ _id: orderId, userId: user.id }, { cancelled: true });
  return { ...order, status: "CANCELLED" };
}

async function listOrders(user) {
  const orders = await Order.find({ userId: user.id }).sort({ createdAt: -1 }).limit(5);
  return orders.map((o) => ({ orderId: o.id, status: getStatus(o), total: o.total }));
}

// Most ordered dishes that the user can still safely order today
async function getFavourites(user) {
  const orders = await Order.find({ userId: user.id, cancelled: { $ne: true } }).sort({ createdAt: -1 }).limit(20);
  const counts = {};
  for (const order of orders) {
    for (const item of order.items) counts[item.dishId] = (counts[item.dishId] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([dishId, times]) => ({ dish: findDish(dishId), times }))
    .filter(({ dish }) => {
      const r = dish && findRestaurant(dish.restaurant_id);
      return r && r.is_open && r.city === user.city && isSafe(dish, user);
    })
    .slice(0, 3)
    .map(({ dish, times }) => ({ ...showDish(dish, user), times, restaurant: findRestaurant(dish.restaurant_id).name }));
}

module.exports = { getFavourites, listOrders, searchRestaurants, getMenu, addToCart, viewCart, previewOrder, placeOrder, trackOrder, cancelOrder };
