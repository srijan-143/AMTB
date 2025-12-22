const express = require("express");
const router = express.Router();
const Booking = require("../models/Booking");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const { authenticateToken } = require("../middleware/auth");

// Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Helper: validate ObjectId
function isValidObjectId(id) {
  try {
    return mongoose.Types.ObjectId.isValid(id);
  } catch {
    return false;
  }
}

// Create new booking (protected route)
router.post("/", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { date, mealType, persons, amount } = req.body;

    // 1) Basic validation
    if (!date || !mealType || !persons || !amount) {
      return res
        .status(400)
        .json({
          error: "Missing required fields: date, mealType, persons, amount",
        });
    }
    if (typeof persons !== "number" || persons <= 0) {
      return res
        .status(400)
        .json({ error: "persons must be a positive number" });
    }
    if (typeof amount !== "number" || amount <= 0) {
      return res
        .status(400)
        .json({ error: "amount must be a positive number" });
    }

    // 2) Create booking in DB
    const booking = new Booking({
      user: userId,
      date,
      mealType,
      persons,
      amount,
      status: "pending", // default pending until payment is confirmed
    });
    await booking.save();

    // 3) Create Razorpay order
    const options = {
      amount: Math.round(amount * 100), // amount in paise
      currency: "INR",
      receipt: booking._id.toString(),
      payment_capture: 1, // auto capture
      notes: { bookingId: booking._id.toString() }, // pass bookingId for webhook
    };

    const order = await razorpay.orders.create(options);

    // Send booking info + Razorpay order to frontend
    return res.json({
      bookingId: booking._id,
      razorpay: {
        // <-- wrap Razorpay info in a single object
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
      },
    });
  } catch (err) {
    console.error("Booking creation failed:", err);
    if (err.name === "ValidationError") {
      return res
        .status(400)
        .json({ error: "ValidationError", details: err.message });
    }
    if (err.code && err.code === 11000) {
      return res
        .status(409)
        .json({ error: "Duplicate key error", details: err.keyValue });
    }
    return res
      .status(500)
      .json({ error: "Server error creating booking", details: err.message });
  }
});

// Get all bookings for logged-in user
router.get("/", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const bookings = await Booking.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate("user", "name email studentId");

    res.json({ bookings });
  } catch (err) {
    console.error("Error fetching bookings:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch bookings", details: err.message });
  }
});

// Get single booking by ID
router.get("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: "Invalid booking ID format" });
    }

    const booking = await Booking.findById(id).populate(
      "user",
      "name email studentId"
    );

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    if (
      booking.user._id.toString() !== req.user.id &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({ error: "Access denied" });
    }

    res.json({ booking });
  } catch (err) {
    console.error("Error fetching booking:", err);
    res
      .status(500)
      .json({ error: "Failed to fetch booking", details: err.message });
  }
});

// Cancel a booking
router.patch("/:id/cancel", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ error: "Invalid booking ID format" });
    }

    const booking = await Booking.findById(id);

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    if (booking.user.toString() !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ error: "Access denied" });
    }

    if (booking.status === "paid") {
      return res
        .status(400)
        .json({ error: "Cannot cancel paid bookings. Please contact admin." });
    }

    booking.status = "cancelled";
    await booking.save();

    res.json({ message: "Booking cancelled successfully", booking });
  } catch (err) {
    console.error("Error cancelling booking:", err);
    res
      .status(500)
      .json({ error: "Failed to cancel booking", details: err.message });
  }
});

module.exports = router;
