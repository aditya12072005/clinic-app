require("dotenv").config();
const express = require("express");
const { Pool, neonConfig } = require("@neondatabase/serverless");
neonConfig.webSocketConstructor = require("ws");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
app.use(express.json());
app.use(express.static("public"));
const db = new Pool({ connectionString: process.env.DATABASE_URL });
db.on("error", (error) => console.log("DB error:", error.message));



app.post("/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "Sab fields bharo" });
  }
  try {
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)",
      [name, email, hash]
    );
    res.json({ message: "Account ban gaya" });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({ message: "Ye email pehle se hai" });
    }
    console.log(error.message);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Email aur password do" });
  }
  try {
    const result = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: "Email ya password galat" });
    }
    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );
    res.json({ message: "Login ho gaya", token });
  } catch (error) {
    console.log(error.message);
    res.status(500).json({ message: "Server error" });
  }
});
require("./booking")(app, db);
app.listen(process.env.PORT || 5000, () => {
  console.log("Server chalu: http://localhost:5000");
});