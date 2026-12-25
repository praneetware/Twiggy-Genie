const dns = require("node:dns");
// Use Google's DNS servers for MongoDB SRV lookups
dns.setServers(["8.8.8.8", "8.8.4.4"]);
const mongoose = require("mongoose");

const User = mongoose.model("User", new mongoose.Schema({
  email: String,
  password: String,
  token: String,
  address: String,
  city: String,
  diet: String,
  allergens: [String],
  budget: Number,
  likes: [String],
  lastShown: Array,
  cart: [{ _id: false, dishId: String, qty: Number }],
}));

const Confirmation = mongoose.model("Confirmation", new mongoose.Schema({
  userId: String,
  cart: String,
  total: Number,
  askedTwice: Boolean,
  expiresAt: Date,
}));

const Order = mongoose.model("Order", new mongoose.Schema({
  userId: String,
  items: Array,
  total: Number,
  cancelled: Boolean,
}, { timestamps: true }));

function connect() {
  return mongoose.connect(process.env.MONGODB_URI);
}

module.exports = { connect, User, Confirmation, Order };
