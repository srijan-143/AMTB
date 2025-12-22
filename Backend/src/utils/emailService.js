const nodemailer = require('nodemailer');

// Create transporter - supports Gmail or custom SMTP
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT || 587,
  secure: process.env.EMAIL_SECURE === 'true',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

/**
 * Send ticket email with PDF attachment
 * @param {string} userEmail - Recipient email address
 * @param {string} ticketPath - Path to the PDF ticket file
 * @param {string} ticketId - Unique ticket ID
 * @param {object} bookingDetails - Additional booking details for email body
 */
async function sendTicketEmail(userEmail, ticketPath, ticketId, bookingDetails = {}) {
  try {
    const { mealType, date, persons, amount } = bookingDetails;
    
    const mailOptions = {
      from: `"Mess Token System" <${process.env.EMAIL_USER}>`,
      to: userEmail,
      subject: `Your Mess Token: ${ticketId}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">🎫 Your Mess Token is Ready!</h2>
          <p>Dear Student,</p>
          <p>Your meal booking has been confirmed. Please find your digital mess token attached to this email.</p>
          
          <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin-top: 0;">Booking Details:</h3>
            <ul style="list-style: none; padding: 0;">
              <li><strong>Token ID:</strong> ${ticketId}</li>
              ${mealType ? `<li><strong>Meal Type:</strong> ${mealType}</li>` : ''}
              ${date ? `<li><strong>Date:</strong> ${new Date(date).toLocaleDateString()}</li>` : ''}
              ${persons ? `<li><strong>Persons:</strong> ${persons}</li>` : ''}
              ${amount ? `<li><strong>Amount Paid:</strong> ₹${amount}</li>` : ''}
            </ul>
          </div>
          
          <p><strong>Instructions:</strong></p>
          <ol>
            <li>Show the attached PDF ticket at the mess counter</li>
            <li>The QR code will be scanned for verification</li>
            <li>Keep this email for your records</li>
          </ol>
          
          <p style="color: #666; font-size: 12px; margin-top: 30px;">
            This is an automated message from the Mess Token Booking System. 
            Please do not reply to this email.
          </p>
        </div>
      `,
      text: `Your Mess Token: ${ticketId}\n\nYour meal booking has been confirmed. Please find your digital mess token attached.\n\nToken ID: ${ticketId}\n${mealType ? `Meal Type: ${mealType}\n` : ''}${date ? `Date: ${new Date(date).toLocaleDateString()}\n` : ''}${persons ? `Persons: ${persons}\n` : ''}${amount ? `Amount Paid: ₹${amount}\n` : ''}\n\nShow this ticket at the mess counter for verification.`,
      attachments: [
        {
          filename: `mess-token-${ticketId}.pdf`,
          path: ticketPath
        }
      ]
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`✅ Email sent to ${userEmail}: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`❌ Email failed to ${userEmail}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Verify email configuration is working
 */
async function verifyEmailConfig() {
  try {
    await transporter.verify();
    console.log('✅ Email service configured correctly');
    return true;
  } catch (error) {
    console.error('❌ Email configuration error:', error.message);
    return false;
  }
}

module.exports = { sendTicketEmail, verifyEmailConfig };
