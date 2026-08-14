require("dotenv").config();
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const tourRoutes = require("./routes/tours");
const expenseRoutes = require("./routes/expenses");
const businessRoutes = require("./routes/business");
const adminRoutes = require("./routes/admin");
const dashboardRoutes = require("./routes/dashboard");

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "*" }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok", service: "Expensio API" }));

app.use("/api/auth", authRoutes);
app.use("/api/tours", tourRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/business", businessRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.use((req, res) => res.status(404).json({ error: "Route not found" }));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Expensio API running on port ${PORT}`));
