const jwt = require("jsonwebtoken");

module.exports = (app, db) => {
  // Token check: user kaun hai?
  const auth = (req, res, next) => {
    try {
      const token = (req.headers.authorization || "").split(" ")[1];
      req.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch {
      res.status(401).json({ message: "Pehle login karo" });
    }
  };

  app.post("/slots", auth, async (req, res) => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Sirf admin" });
    }
    const { starts_at, ends_at } = req.body;
        try {
      const r = await db.query(
        "INSERT INTO slots (starts_at, ends_at) VALUES ($1, $2) RETURNING *",
        [starts_at, ends_at]
      );
      res.json(r.rows[0]);
    } catch (error) {
      if (error.code === "23P01") {
        return res.status(409).json({ message: "This time overlaps another slot" });
      }
      console.log(error.message);
      res.status(500).json({ message: "Could not add the slot" });
    }
  });

  app.get("/slots", async (req, res) => {
    const r = await db.query(
      `SELECT * FROM slots WHERE starts_at > now() AND id NOT IN
       (SELECT slot_id FROM appointments WHERE status = 'booked')
       ORDER BY starts_at`
    );
    res.json(r.rows);
  });

  app.post("/book", auth, async (req, res) => {
    try {
      const r = await db.query(
        `INSERT INTO appointments (user_id, slot_id)
         SELECT $1, id FROM slots WHERE id = $2 AND starts_at > now()`,
        [req.user.id, req.body.slot_id]
      );
      if (r.rowCount === 0) {
        return res.status(404).json({ message: "Slot nahi mila" });
      }
      res.json({ message: "Booking ho gayi" });
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({ message: "Slot pehle se booked hai" });
      }
      console.log(error.message);
      res.status(500).json({ message: "Server error" });
    }
  });

  app.post("/cancel", auth, async (req, res) => {
    const r = await db.query(
      "UPDATE appointments SET status = 'cancelled' WHERE slot_id = $1 AND user_id = $2 AND status = 'booked'",
      [req.body.slot_id, req.user.id]
    );
    res.json({ message: r.rowCount ? "Cancel ho gayi" : "Booking nahi mili" });
  });
    app.get("/my-bookings", auth, async (req, res) => {
    const r = await db.query(
      `SELECT s.id, s.starts_at FROM appointments a
       JOIN slots s ON s.id = a.slot_id
       WHERE a.user_id = $1 AND a.status = 'booked' ORDER BY s.starts_at`,
      [req.user.id]
    );
    res.json(r.rows);
  });
    app.get("/all-bookings", auth, async (req, res) => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Sirf admin" });
    }
    const r = await db.query(
      `SELECT u.name, u.email, s.starts_at FROM appointments a
       JOIN users u ON u.id = a.user_id
       JOIN slots s ON s.id = a.slot_id
       WHERE a.status = 'booked' ORDER BY s.starts_at`
    );
    res.json(r.rows);
  });
};