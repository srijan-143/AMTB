const express = require('express');
const router = express.Router();
const crypto = require("crypto");
const Booking = require('../models/Booking');
const { generateTicketId, generateTicketPDF } = require('../utils/ticketGenerator');

const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

router.post(
  '/',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    console.log('\n========== WEBHOOK RECEIVED ==========');
    console.log('Time:', new Date().toISOString());
    console.log('Body length:', req.body.length);
    
    const receivedSignature = req.headers['x-razorpay-signature'];
    console.log('Signature present?', !!receivedSignature);
    console.log('Webhook secret present?', !!RAZORPAY_WEBHOOK_SECRET);

    if (!receivedSignature || !RAZORPAY_WEBHOOK_SECRET) {
      console.log('❌ Missing signature or secret');
      return res.status(400).send("Missing signature or secret");
    }

    // Validate signature
    const expectedSignature = crypto
      .createHmac("sha256", RAZORPAY_WEBHOOK_SECRET)
      .update(req.body)
      .digest("hex");

    console.log('Expected sig:', expectedSignature.substring(0, 10) + '...');
    console.log('Received sig:', receivedSignature.substring(0, 10) + '...');
    console.log('Signatures match?', expectedSignature === receivedSignature);

    if (expectedSignature !== receivedSignature) {
      console.log('❌ Signature validation failed');
      return res.status(400).send("Invalid signature");
    }

    console.log('✅ Signature validated');

    const event = JSON.parse(req.body);
    console.log('Event type:', event.event);
    console.log('Full event:', JSON.stringify(event, null, 2));

    // Handle Razorpay payment success
    if (event.event === "payment.captured") {
      console.log('🎯 Payment captured event detected');
      
      const payment = event.payload.payment.entity;
      const bookingId = payment.notes?.bookingId;
      
      console.log('Booking ID from notes:', bookingId);

      const booking = await Booking.findById(bookingId).populate(
        "user",
        "name email studentId"
      );

      console.log('Booking found?', !!booking);

      if (booking) {
        console.log('Previous status:', booking.status);
        
        booking.status = "paid";
        booking.ticketId = generateTicketId();

        try {
          const pdfPath = await generateTicketPDF(booking);
          booking.pdfPath = pdfPath;
          console.log(`✅ Ticket created for booking ${bookingId}: ${booking.ticketId}`);
        } catch (error) {
          console.error("❌ Error generating ticket:", error);
        }

        await booking.save();
        console.log('✅ Booking status updated to: PAID');
      } else {
        console.log('❌ Booking not found in database');
      }
    } else {
      console.log('⚠️ Event type not "payment.captured":', event.event);
    }

    console.log('========== WEBHOOK END ==========\n');
    res.json({ status: "ok" });
  }
);

module.exports = router;