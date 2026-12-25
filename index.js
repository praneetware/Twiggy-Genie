const path = require("path");

const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { connect, User } = require("./db");
const shop = require("./shop");
const createMcpServer = require("./mcp");
const chat = require("./agent");

const app = express();
app.use(express.json());
app.use(express.static("public"));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
app.use(async (req, res, next) => {
  await connect();
  next();
});

const newToken = () => crypto.randomBytes(24).toString("hex");

const allergenList = [...new Set(require("./data/dishes.json").flatMap((d) => d.allergens))];
const otherNames = { peanuts: "peanut", nuts: "tree_nut", "tree nuts": "tree_nut", milk: "dairy", eggs: "egg", soya: "soy", prawns: "shellfish", wheat: "gluten" };

// "Peanuts" becomes "peanut". An unknown allergy is an error, never silently ignored
function cleanAllergen(word) {
  const text = String(word).trim().toLowerCase();
  const name = otherNames[text] || text;
  if (!allergenList.includes(name)) throw new Error(`Unknown allergy "${word}". Use: ${allergenList.join(", ")}`);
  return name;
}

function profileFrom(body) {
  const { diet, allergens = [], city, budget = 500, address } = body;
  if (!["veg", "jain", "eggetarian", "nonveg"].includes(diet) || !city || !Array.isArray(allergens)) {
    throw new Error("diet, city and allergens are required");
  }
  return { diet, allergens: allergens.map(cleanAllergen), city, budget, address };
}

async function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  req.user = token && (await User.findOne({ token }));
  if (!req.user) return res.status(401).json({ error: "Please log in" });
  next();
}

app.post("/api/eval/token", async (req, res) => {
  const user = await User.create({ ...profileFrom(req.body || {}), token: newToken() });
  res.json({ token: user.token });
});

app.post("/api/signup", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 8) throw new Error("Email and a password of 8+ characters needed");
  if (await User.exists({ email: String(email) })) throw new Error("Email already used");
  const user = await User.create({
    ...profileFrom(req.body), email, password: await bcrypt.hash(password, 10), token: newToken(),
  });
  res.json({ token: user.token });
});

app.post("/api/login", async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email) });
  const ok = user && (await bcrypt.compare(String(req.body.password), user.password));
  if (!ok) throw new Error("Wrong email or password");
  user.token = newToken();
  await user.save();
  res.json({ token: user.token });
});

app.get("/api/history", auth, async (req, res) => {
  res.json({ allergens: req.user.allergens, likes: req.user.likes, favourites: await shop.getFavourites(req.user) });
});
app.get("/api/allergens", (req, res) => res.json(allergenList));

app.get("/api/profile", auth, (req, res) => {
  const { diet, allergens, city, budget, address } = req.user;
  res.json({ diet, allergens, city, budget, address });
});
app.post("/api/profile", auth, async (req, res) => {
  const profile = profileFrom(req.body);
  await User.updateOne({ _id: req.user.id }, { ...profile, cart: [], likes: [] });
  res.json(profile);
});

// Commerce API
app.get("/api/restaurants", auth, (req, res) => {
  const q = req.query;
  res.json(shop.searchRestaurants(req.user, {
    name: q.name, cuisine: q.cuisine, veg: q.veg === "true",
    maxPrice: Number(q.maxPrice), minRating: Number(q.minRating), maxEta: Number(q.maxEta),
  }));
});
app.get("/api/restaurants/:restaurantId/menu", auth, (req, res) => res.json(shop.getMenu(req.user, req.params)));
app.get("/api/cart", auth, (req, res) => res.json(shop.viewCart(req.user)));
app.post("/api/cart", auth, async (req, res) => res.json(await shop.addToCart(req.user, req.body)));
app.post("/api/orders/preview", auth, async (req, res) => res.json(await shop.previewOrder(req.user, req.body || {})));
app.post("/api/orders", auth, async (req, res) => res.json(await shop.placeOrder(req.user, req.body)));
app.get("/api/orders", auth, async (req, res) => res.json(await shop.listOrders(req.user)));
app.get("/api/orders/:orderId", auth, async (req, res) => res.json(await shop.trackOrder(req.user, req.params)));
app.delete("/api/orders/:orderId", auth, async (req, res) => res.json(await shop.cancelOrder(req.user, req.params)));

// Chat: sends one JSON object per line, so tool calls show up as they happen
app.post("/api/chat", auth, async (req, res) => {
  const send = (event) => res.write(JSON.stringify(event) + "\n");
  try {
    await chat(req.user, req.body.messages, send);
  } catch (error) {
    send({ text: error.message });
  }
  res.end();
});

app.post("/mcp", auth, async (req, res) => {
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await createMcpServer(req.user).connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (req, res) => res.status(405).end());

app.use((error, req, res, next) => res.status(400).json({ error: error.message }));

if (!process.env.VERCEL) app.listen(3000, () => console.log("http://localhost:3000"));
module.exports = app;
