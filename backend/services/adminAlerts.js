const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const AdminAlert = require('../models/AdminAlert');

const retryDelaysMs = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000, 6 * 60 * 60_000];
let worker;

function getEmailConfiguration() {
	const port = Number(process.env.SMTP_PORT || 587);
	const config = {
		host: process.env.SMTP_HOST,
		port,
		secure: process.env.SMTP_SECURE === 'true' || port === 465,
		user: process.env.SMTP_USER,
		pass: process.env.SMTP_PASS,
		from: process.env.ADMIN_ALERT_EMAIL_FROM,
		to: process.env.ADMIN_ALERT_EMAIL_TO
	};
	return Number.isInteger(port) && port > 0 && port <= 65535
		&& Object.values(config).every(value => value !== undefined && value !== '');
}

function maskEmail(email) {
	const [name, domain] = String(email || '').split('@');
	if (!name || !domain) return '';
	return `${name.slice(0, 1)}***@${domain}`;
}

function safeErrorMessage(error) {
	let message = String(error?.message || 'Email delivery failed');
	for (const secret of [process.env.SMTP_PASS, process.env.SMTP_USER]) {
		if (secret) message = message.split(secret).join('[redacted]');
	}
	return message.slice(0, 500);
}

async function sendEmail({ subject, message }) {
	if (!getEmailConfiguration()) {
		throw new Error('Admin email alerts are not configured. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, ADMIN_ALERT_EMAIL_FROM, and ADMIN_ALERT_EMAIL_TO.');
	}
	const port = Number(process.env.SMTP_PORT || 587);
	const transporter = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port,
		secure: process.env.SMTP_SECURE === 'true' || port === 465,
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
		connectionTimeout: 8000,
		greetingTimeout: 8000,
		socketTimeout: 12000
	});
	await transporter.sendMail({
		from: process.env.ADMIN_ALERT_EMAIL_FROM,
		to: process.env.ADMIN_ALERT_EMAIL_TO,
		subject,
		text: `${message}\n\nThis is an automated MRC Auto operations alert. Sign in to the admin dashboard to review the record.`
	});
}

async function queueAdminAlert({ type, reference, subject, message }) {
	try {
		const alert = await AdminAlert.create({ type, reference, subject, message });
		setImmediate(() => {
			dispatchAdminAlert(alert._id).catch(error => {
				console.error(`Admin alert dispatch failed for ${alert._id}:`, safeErrorMessage(error));
			});
		});
		return alert;
	} catch (error) {
		console.error('Unable to queue admin alert:', safeErrorMessage(error));
		return null;
	}
}

async function dispatchAdminAlert(id) {
	const alert = await AdminAlert.findOneAndUpdate({
		_id: id,
		status: { $in: ['pending', 'failed'] },
		attempts: { $lt: retryDelaysMs.length },
		nextAttemptAt: { $lte: new Date() }
	}, {
		$set: { status: 'sending', lastError: '' },
		$inc: { attempts: 1 }
	}, { new: true });
	if (!alert) return null;

	try {
		await sendEmail(alert);
		alert.status = 'delivered';
		alert.lastError = '';
		alert.deliveredAt = new Date();
		alert.nextAttemptAt = null;
		await alert.save();
		return alert;
	} catch (error) {
		alert.status = 'failed';
		alert.lastError = safeErrorMessage(error);
		alert.nextAttemptAt = new Date(Date.now() + retryDelaysMs[Math.min(alert.attempts - 1, retryDelaysMs.length - 1)]);
		await alert.save();
		console.error(`Admin alert email delivery failed for ${alert._id}:`, alert.lastError);
		return alert;
	}
}

async function retryAdminAlert(id) {
	if (!mongoose.isValidObjectId(id)) return null;
	const alert = await AdminAlert.findOneAndUpdate({
		_id: id,
		status: { $in: ['pending', 'failed'] }
	}, {
		$set: { status: 'pending', attempts: 0, lastError: '', nextAttemptAt: new Date() },
		$unset: { deliveredAt: 1 }
	}, { new: true });
	if (!alert) return AdminAlert.findById(id);
	return dispatchAdminAlert(alert._id);
}

async function processDueAlerts() {
	try {
		await AdminAlert.updateMany({
			status: 'sending',
			updatedAt: { $lte: new Date(Date.now() - 2 * 60_000) }
		}, {
			$set: {
				status: 'pending',
				nextAttemptAt: new Date(),
				lastError: 'Recovered an interrupted email delivery attempt.'
			}
		});
		const dueAlerts = await AdminAlert.find({
			status: { $in: ['pending', 'failed'] },
			attempts: { $lt: retryDelaysMs.length },
			nextAttemptAt: { $lte: new Date() }
		}).select('_id').sort({ createdAt: 1 }).limit(10).lean();
		await Promise.all(dueAlerts.map(alert => dispatchAdminAlert(alert._id)));
	} catch (error) {
		console.error('Admin alert worker failed:', safeErrorMessage(error));
	}
}

function startAdminAlertWorker() {
	if (worker) return;
	worker = setInterval(processDueAlerts, 30_000);
	worker.unref();
	void processDueAlerts();
}

module.exports = {
	queueAdminAlert,
	dispatchAdminAlert,
	retryAdminAlert,
	processDueAlerts,
	startAdminAlertWorker,
	getEmailConfiguration,
	maskEmail,
	sendEmail
};
