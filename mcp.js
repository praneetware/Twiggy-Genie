const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { z } = require("zod");
const shop = require("./shop");

const text = z.string();
const number = z.number();
// coerce accepts "5" as 5, because some models send numbers as text
const optionalNumber = z.coerce.number().optional();
const yesNo = z.boolean().optional();

const dish = z.object({ dishId: text, name: text, price: number, spice: number, eta: number, qty: optionalNumber });
const cart = { items: z.array(dish), total: number };
const order = { orderId: text, status: text, total: number };
const restaurant = z.object({ restaurantId: text, name: text, rating: number, dishes: z.array(dish) });

// name, description, input, output, function
const tools = [
  ["search_restaurants", "Search open restaurants and dishes",
    { name: text.optional(), cuisine: text.optional(), veg: yesNo, nonVeg: yesNo, maxPrice: optionalNumber, minRating: optionalNumber, maxEta: optionalNumber, minSpice: optionalNumber },
    { restaurants: z.array(restaurant), note: text.optional() }, shop.searchRestaurants],
  ["get_menu", "Get a restaurant's menu", { restaurantId: text }, { dishes: z.array(dish) }, shop.getMenu],
  ["add_to_cart", "Set the quantity of a dish (quantity 0 removes it; there is no separate remove tool)",
    { dishId: text, quantity: z.number().int().min(0).max(50).optional() }, cart, shop.addToCart],
  ["view_cart", "See the cart", {}, cart, shop.viewCart],
  ["preview_order", "Preview the order and get a confirmation id",
    { maxTotal: optionalNumber }, { ...cart, confirmationId: text, above2000: z.boolean() }, shop.previewOrder],
  ["place_order", "Place the order after the user says yes",
    { confirmationId: text, confirmHighValue: yesNo }, order, shop.placeOrder],
  ["track_order", "Track an order", { orderId: text }, order, shop.trackOrder],
  ["cancel_order", "Cancel an order", { orderId: text }, order, shop.cancelOrder],
];

function createMcpServer(user) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  for (const [name, description, inputSchema, outputSchema, run] of tools) {
    server.registerTool(name, { description, inputSchema, outputSchema }, async (args) => {
      try {
        const result = await run(user, args);
        return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
      } catch (error) {
        return { content: [{ type: "text", text: error.message }], isError: true };
      }
    });
  }
  return server;
}

module.exports = createMcpServer;
