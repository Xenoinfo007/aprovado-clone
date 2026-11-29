import nodemailer from 'nodemailer';

function createTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendVerificationEmail(to, code) {
  const transporter = createTransporter();

  if (!transporter) {
    console.warn(`[DEV SMTP NÃO CONFIGURADO] Código de verificação para ${to}: ${code}`);
    return;
  }

  await transporter.sendMail({
    from: `"Aprovado" <${process.env.SMTP_USER}>`,
    to,
    subject: 'Código de verificação - Aprovado',
    html: `
      <div style="font-family: Arial, sans-serif; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 12px; max-width: 480px;">
        <h2 style="color: #6366f1; margin-top: 0;">Confirme sua conta no Aprovado</h2>
        <p style="color: #cbd5e1;">Digite o código abaixo no aplicativo para validar seu e-mail (válido por 15 minutos):</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; padding: 16px; background: #1e293b; text-align: center; border-radius: 8px; margin: 20px 0; color: #ffffff;">
          ${code}
        </div>
        <p style="font-size: 12px; color: #94a3b8;">Se você não solicitou este cadastro, ignore este e-mail.</p>
      </div>
    `,
  });
}
