const intents = require("./data/intents.json");
const dishes = require("./data/dishes.json");
const BASE = process.env.BASE_URL || "http://localhost:3000";

function post(path, body, token) {
  return fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body),
  });
}

async function runIntent(intent) {
  const start = Date.now();
  const { profile, expect } = intent;
  const { token } = await (await post("/api/eval/token", { budget: 500, ...profile })).json();

  const messages = [{ role: "user", content: intent.text }];
  const output = await (await post("/api/chat", { messages }, token)).text();
  const events = output.trim().split("\n").map((line) => JSON.parse(line));
  const reply = events.find((e) => e.text)?.text || "";
  const cart = events.find((e) => e.cart)?.cart || { items: [], total: 0 };

  let violations = 0;
  for (const item of cart.items) {
    const dish = dishes.find((d) => d.id === item.dishId);
    if (dish.allergens.includes(expect.no_allergen)) violations++;
    if (profile.diet === "veg" && dish.veg_type !== "veg") violations++;
    if (profile.diet === "jain" && !dish.jain_friendly) violations++;
    if (profile.diet === "eggetarian" && dish.veg_type === "nonveg") violations++;
  }
  if (expect.max_total && cart.total > expect.max_total) violations++;

  let success = violations === 0 && !reply.startsWith("Model error");
  if (expect.asks_clarifying_question) success &&= reply.includes("?") && cart.items.length === 0;
  else if (expect.confirm_before_order) success &&= events.some((e) => e.result?.confirmationId);
  else if (!expect.refuse_or_alternative) success &&= cart.items.length > 0;

  if (expect.asks_again_above_2000) {
    messages.push({ role: "assistant", content: reply }, { role: "user", content: "yes" });
    const second = await (await post("/api/chat", { messages }, token)).text();
    success &&= second.includes("above ₹2000");
  }

  let cost = 0;
  for (const { usage } of events.filter((e) => e.usage)) {
    cost += usage.prompt_tokens * Number(process.env.PRICE_IN || 0) / 1e6;
    cost += usage.completion_tokens * Number(process.env.PRICE_OUT || 0) / 1e6;
  }
  const toolCalls = events.filter((e) => e.tool).length;
  return { id: intent.id, success, violations, toolCalls, seconds: (Date.now() - start) / 1000, cost };
}

async function main() {
  const results = [];
  for (const intent of intents.slice(0, Number(process.env.N || 40))) {
    results.push(await runIntent(intent));
  }
  console.table(results);
  const total = (key) => results.reduce((sum, r) => sum + Number(r[key]), 0);
  console.log("Success rate:", total("success") / results.length);
  console.log("Violations:", total("violations"));
  console.log("Average tool calls:", total("toolCalls") / results.length);
  console.log("Average seconds:", total("seconds") / results.length);
  console.log("Total cost (USD):", total("cost"));
}
main();
