// ============================================
// بوت واتساب احترافي - SamirNet_Bot
// باستخدام Pairing Code بدلاً من QR
// ============================================

require('dotenv').config();
const { makeWASocket, useMultiFileAuthState, DisconnectReason, downloadContentFromMessage, getContentType } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const Pino = require('pino');
const fs = require('fs-extra');
const axios = require('axios');
const moment = require('moment-timezone');
const path = require('path');
const readline = require('readline');

// ========== إعدادات البوت من ملف .env ==========
const CONFIG = {
    COMMAND_PREFIX: process.env.COMMAND_PREFIX || '!',
    OWNER_NUMBER: process.env.OWNER_NUMBER || null,
    BOT_NAME: process.env.BOT_NAME || 'SamirNet_Bot',
    AUTO_REPLY: true,
    ANTI_DELETE: true,
    ANTI_VIEW_ONCE: true,
    SAVE_MEDIA: true,
    MAX_MESSAGES_LOG: 100,
    TIMEZONE: 'Asia/Riyadh',
    SESSION_DIR: 'auth',
    PAIRING_PHONE: process.env.PAIRING_PHONE || null  // رقم البوت الذي سيربط (بدون @s.whatsapp.net)
};

// ========== الخدمات المقدمة ==========
const SERVICES = [
    '🎨 تصميم مواقع إلكترونية',
    '📱 برمجة تطبيقات واتساب',
    '💡 استشارات تقنية',
    '📈 صيانة حسابات التواصل الاجتماعي',
    '🤖 تطوير بوتات واتساب',
    '🔧 حلول برمجية مخصصة'
];

// ========== رسائل البوت (نفس السابق) ==========
const MESSAGES = {
    WELCOME: (name) => `👋 أهلاً بك ${name || 'عزيزي'} في بوت ${CONFIG.BOT_NAME} المتطور!

✨ *الميزات المتاحة:*
• ردود تلقائية ذكية
• أوامر متعددة
• حفظ الوسائط
• كشف الرسائل المحذوفة
• رسائل مرة واحدة

📝 *الأوامر المتاحة:*
${CONFIG.COMMAND_PREFIX}help - عرض المساعدة
${CONFIG.COMMAND_PREFIX}menu - قائمة الأوامر
${CONFIG.COMMAND_PREFIX}time - الوقت الحالي
${CONFIG.COMMAND_PREFIX}date - التاريخ
${CONFIG.COMMAND_PREFIX}services - الخدمات
${CONFIG.COMMAND_PREFIX}ping - قياس الاستجابة
${CONFIG.COMMAND_PREFIX}info - معلومات البوت
${CONFIG.COMMAND_PREFIX}stats - إحصائيات
${CONFIG.COMMAND_PREFIX}owner - تواصل مع المطور

💡 *ملاحظة:* البوت يعمل 24/7 بشكل آمن ومستقر`,

    HELP: `✨ *قائمة الأوامر التفصيلية* ✨

📌 *الأوامر الأساسية:*
${CONFIG.COMMAND_PREFIX}help - عرض هذه القائمة
${CONFIG.COMMAND_PREFIX}menu - عرض القائمة الرئيسية
${CONFIG.COMMAND_PREFIX}time - عرض الوقت الحالي
${CONFIG.COMMAND_PREFIX}date - عرض التاريخ
${CONFIG.COMMAND_PREFIX}ping - قياس سرعة الاستجابة

📌 *الخدمات:*
${CONFIG.COMMAND_PREFIX}services - عرض الخدمات المتاحة
${CONFIG.COMMAND_PREFIX}order <الخدمة> - طلب خدمة

📌 *المعلومات:*
${CONFIG.COMMAND_PREFIX}info - معلومات عن البوت
${CONFIG.COMMAND_PREFIX}stats - إحصائيات الاستخدام
${CONFIG.COMMAND_PREFIX}owner - التواصل مع المطور

🎯 *للاستفسار:* تواصل مباشرة مع المطور`,

    INFO: (botInfo) => `🤖 *معلومات البوت*
━━━━━━━━━━━━━━━━━━
📛 *الاسم:* ${CONFIG.BOT_NAME}
🔧 *الإصدار:* 2.0.0
⚡ *الحالة:* نشط 🟢
📊 *المكتبة:* Baileys (WebSocket)
👤 *المطور:* ${CONFIG.OWNER_NUMBER ? `@${CONFIG.OWNER_NUMBER}` : 'المطور'}
📅 *تاريخ التشغيل:* ${moment(botInfo.startTime).tz(CONFIG.TIMEZONE).format('YYYY/MM/DD HH:mm')}
⏱️ *مدة التشغيل:* ${botInfo.uptime}
📨 *الرسائل المعالجة:* ${botInfo.messagesCount}
👥 *المستخدمين:* ${botInfo.usersCount}
━━━━━━━━━━━━━━━━━━
💡 *للاستفسار:* استخدم ${CONFIG.COMMAND_PREFIX}owner`
};

// ========== إحصائيات البوت ==========
let botStats = {
    startTime: Date.now(),
    messagesCount: 0,
    users: new Set(),
    commandsExecuted: 0,
    mediaSaved: 0
};

let usersDB = new Map();
let deletedMessages = new Map();

// ========== الأوامر (نفس السابق) ==========
const commands = new Map();

commands.set('help', {
    name: 'help',
    aliases: ['مساعدة', 'h'],
    description: 'عرض قائمة الأوامر',
    execute: async (sock, message, args, sender, text) => {
        await sock.sendMessage(message.key.remoteJid, { text: MESSAGES.HELP });
    }
});

commands.set('menu', {
    name: 'menu',
    aliases: ['قائمة', 'm'],
    description: 'عرض القائمة الرئيسية',
    execute: async (sock, message, args, sender, text) => {
        let menuText = `🌟 *${CONFIG.BOT_NAME} - القائمة الرئيسية* 🌟\n\n`;
        menuText += `📌 *الأوامر المتاحة:*\n`;
        for (let [cmdName, cmd] of commands) {
            menuText += `▫️ ${CONFIG.COMMAND_PREFIX}${cmdName} - ${cmd.description}\n`;
        }
        menuText += `\n💡 *عدد الأوامر:* ${commands.size}`;
        await sock.sendMessage(message.key.remoteJid, { text: menuText });
    }
});

commands.set('time', {
    name: 'time',
    aliases: ['وقت', 'الساعة'],
    description: 'عرض الوقت الحالي',
    execute: async (sock, message, args, sender, text) => {
        const now = moment().tz(CONFIG.TIMEZONE);
        const timeString = now.format('hh:mm:ss A');
        const dateString = now.format('dddd, Do MMMM YYYY');
        await sock.sendMessage(message.key.remoteJid, {
            text: `🕒 *الوقت الحالي:* ${timeString}\n📅 *التاريخ:* ${dateString}`
        });
    }
});

commands.set('date', {
    name: 'date',
    aliases: ['تاريخ', 'اليوم'],
    description: 'عرض التاريخ الحالي',
    execute: async (sock, message, args, sender, text) => {
        const now = moment().tz(CONFIG.TIMEZONE);
        const dateString = now.format('dddd، Do MMMM YYYY');
        const hijriDate = now.format('iYYYY/iM/iD');
        await sock.sendMessage(message.key.remoteJid, {
            text: `📅 *التاريخ الميلادي:* ${dateString}\n🕌 *التاريخ الهجري:* ${hijriDate}`
        });
    }
});

commands.set('services', {
    name: 'services',
    aliases: ['خدمات', 'الخدمات'],
    description: 'عرض الخدمات المتاحة',
    execute: async (sock, message, args, sender, text) => {
        let servicesList = '*🚀 الخدمات التي نقدمها:*\n━━━━━━━━━━━━━━━━━━\n\n';
        SERVICES.forEach((service, index) => {
            servicesList += `${index + 1}. ${service}\n`;
        });
        servicesList += `\n━━━━━━━━━━━━━━━━━━\n💬 *لطلب خدمة:* استخدم ${CONFIG.COMMAND_PREFIX}order <رقم الخدمة>\n📞 *للاستفسار:* ${CONFIG.COMMAND_PREFIX}owner`;
        await sock.sendMessage(message.key.remoteJid, { text: servicesList });
    }
});

commands.set('order', {
    name: 'order',
    aliases: ['طلب', 'اطلب'],
    description: 'طلب خدمة',
    execute: async (sock, message, args, sender, text) => {
        if (!args.length) {
            await sock.sendMessage(message.key.remoteJid, {
                text: `⚠️ *يرجى تحديد رقم الخدمة*\n\nمثال: ${CONFIG.COMMAND_PREFIX}order 1\n\nلرؤية الخدمات: ${CONFIG.COMMAND_PREFIX}services`
            });
            return;
        }

        const serviceIndex = parseInt(args[0]) - 1;
        if (isNaN(serviceIndex) || serviceIndex < 0 || serviceIndex >= SERVICES.length) {
            await sock.sendMessage(message.key.remoteJid, {
                text: `❌ *خدمة غير صحيحة*\nالخدمات المتاحة: 1-${SERVICES.length}`
            });
            return;
        }

        const selectedService = SERVICES[serviceIndex];
        const userName = message.pushName || 'عميل';

        await sock.sendMessage(message.key.remoteJid, {
            text: `✅ *تم استلام طلبك بنجاح!*\n\n📋 *الخدمة:* ${selectedService}\n👤 *العميل:* ${userName}\n📞 *رقمك:* ${sender.split('@')[0]}\n\n⏳ سيتم التواصل معك قريباً.`
        });

        if (CONFIG.OWNER_NUMBER) {
            const ownerJid = CONFIG.OWNER_NUMBER.includes('@') ? CONFIG.OWNER_NUMBER : `${CONFIG.OWNER_NUMBER}@s.whatsapp.net`;
            await sock.sendMessage(ownerJid, {
                text: `🆕 *طلب خدمة جديد!*\n\n📋 الخدمة: ${selectedService}\n👤 العميل: ${userName}\n📱 الرقم: ${sender.split('@')[0]}\n🕒 الوقت: ${moment().tz(CONFIG.TIMEZONE).format('HH:mm:ss')}`
            });
        }
    }
});

commands.set('ping', {
    name: 'ping',
    aliases: ['pong', 'سرعة'],
    description: 'قياس سرعة الاستجابة',
    execute: async (sock, message, args, sender, text) => {
        const start = Date.now();
        await sock.sendMessage(message.key.remoteJid, { text: '🏓 جاري القياس...' });
        const latency = Date.now() - start;
        const status = latency < 500 ? 'ممتازة 🟢' : latency < 1000 ? 'جيدة 🟡' : 'بطيئة 🔴';
        await sock.sendMessage(message.key.remoteJid, {
            text: `⚡ *سرعة الاستجابة:* ${latency}ms\n📊 *الحالة:* ${status}`
        });
    }
});

commands.set('info', {
    name: 'info',
    aliases: ['معلومات', 'حول'],
    description: 'معلومات عن البوت',
    execute: async (sock, message, args, sender, text) => {
        const uptime = moment.duration(Date.now() - botStats.startTime);
        const uptimeString = `${Math.floor(uptime.asDays())} يوم ${uptime.hours()} ساعة ${uptime.minutes()} دقيقة`;
        const botInfo = {
            startTime: botStats.startTime,
            uptime: uptimeString,
            messagesCount: botStats.messagesCount,
            usersCount: botStats.users.size
        };
        await sock.sendMessage(message.key.remoteJid, { text: MESSAGES.INFO(botInfo) });
    }
});

commands.set('stats', {
    name: 'stats',
    aliases: ['احصائيات', 'إحصائيات'],
    description: 'عرض إحصائيات البوت',
    execute: async (sock, message, args, sender, text) => {
        const uptime = moment.duration(Date.now() - botStats.startTime);
        const statsText = `📊 *إحصائيات البوت*
━━━━━━━━━━━━━━━━━━
⏱️ *مدة التشغيل:* ${Math.floor(uptime.asDays())} يوم
📨 *الرسائل المعالجة:* ${botStats.messagesCount}
⚙️ *الأوامر المنفذة:* ${botStats.commandsExecuted}
👥 *المستخدمين:* ${botStats.users.size}
💾 *الوسائط المحفوظة:* ${botStats.mediaSaved}
🔄 *الذاكرة المستخدمة:* ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB
━━━━━━━━━━━━━━━━━━
🤖 *الحالة:* نشط 🟢`;
        await sock.sendMessage(message.key.remoteJid, { text: statsText });
    }
});

commands.set('owner', {
    name: 'owner',
    aliases: ['المطور', 'ادارة'],
    description: 'التواصل مع المطور',
    execute: async (sock, message, args, sender, text) => {
        const ownerText = `👨‍💻 *معلومات المطور*
━━━━━━━━━━━━━━━━━━
📛 *الاسم:* ${CONFIG.BOT_NAME} Team
📧 *للتواصل:* 
▫️ ${CONFIG.OWNER_NUMBER ? `واتساب: ${CONFIG.OWNER_NUMBER}` : 'قريباً'}
▫️ البريد: support@bot.com
━━━━━━━━━━━━━━━━━━
💡 *للاستفسار:* أرسل رسالتك وسنرد عليك قريباً`;
        await sock.sendMessage(message.key.remoteJid, { text: ownerText });
    }
});

commands.set('joke', {
    name: 'joke',
    aliases: ['نكتة', 'ضحك'],
    description: 'نكتة عشوائية',
    execute: async (sock, message, args, sender, text) => {
        const jokes = [
            '😂 واحد سأل صاحبه: ليه الحاسوب دايم بارد؟ قاله: عنده مروحة!',
            '🤣 مرة واحد سأل صاحبه: شو الفرق بين البرتقالة والتفاحة؟ قاله: ما في! كلها فواكه',
            '😄 الأستاذ: عرفوني الفرق بين "لا" و "لم"؟ الطالب: "لا" للرفض و "لم" للماضي! الأستاذ: خطأ! "لا" للسؤال و "لم" للتعجب!'
        ];
        const randomJoke = jokes[Math.floor(Math.random() * jokes.length)];
        await sock.sendMessage(message.key.remoteJid, { text: randomJoke });
    }
});

// ========== دوال مساعدة ==========
function getMessageText(msg) {
    try {
        if (msg.message?.conversation) return msg.message.conversation;
        if (msg.message?.extendedTextMessage?.text) return msg.message.extendedTextMessage.text;
        if (msg.message?.imageMessage?.caption) return msg.message.imageMessage.caption;
        if (msg.message?.videoMessage?.caption) return msg.message.videoMessage.caption;
        if (msg.message?.documentMessage?.caption) return msg.message.documentMessage.caption;
        return '';
    } catch {
        return '';
    }
}

async function downloadMedia(msg, type = 'image') {
    try {
        let mediaMessage;
        if (type === 'image') mediaMessage = msg.message?.imageMessage;
        else if (type === 'video') mediaMessage = msg.message?.videoMessage;
        else if (type === 'document') mediaMessage = msg.message?.documentMessage;
        else if (type === 'audio') mediaMessage = msg.message?.audioMessage;
        if (!mediaMessage) return null;

        const stream = await downloadContentFromMessage(mediaMessage, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const mediaDir = path.join(__dirname, 'media');
        await fs.ensureDir(mediaDir);
        const ext = mediaMessage.mimetype?.split('/')[1] || 'bin';
        const fileName = `${Date.now()}_${mediaMessage.fileName || `file.${ext}`}`;
        const filePath = path.join(mediaDir, fileName);
        await fs.writeFile(filePath, buffer);

        botStats.mediaSaved++;
        return { buffer, filePath, fileName, mimetype: mediaMessage.mimetype };
    } catch (err) {
        console.error('خطأ في تحميل الوسائط:', err);
        return null;
    }
}

// ========== معالجة الرسائل (نفس السابق) ==========
async function handleMessage(sock, msg) {
    try {
        if (msg.key.fromMe) return;

        botStats.messagesCount++;
        const sender = msg.key.remoteJid;
        const isGroup = sender.endsWith('@g.us');
        const senderId = isGroup ? (msg.key.participant || sender) : sender;
        botStats.users.add(senderId);

        if (CONFIG.ANTI_DELETE && msg.message) {
            deletedMessages.set(msg.key.id, msg);
            if (deletedMessages.size > CONFIG.MAX_MESSAGES_LOG) {
                const firstKey = deletedMessages.keys().next().value;
                deletedMessages.delete(firstKey);
            }
        }

        if (CONFIG.ANTI_VIEW_ONCE) {
            const viewOnceMsg = msg.message?.viewOnceMessageV2?.message;
            if (viewOnceMsg) {
                console.log('🔍 تم كشف رسالة مرة واحدة');
            }
        }

        if (CONFIG.SAVE_MEDIA) {
            if (msg.message?.imageMessage) await downloadMedia(msg, 'image');
            else if (msg.message?.videoMessage) await downloadMedia(msg, 'video');
        }

        const messageText = getMessageText(msg);
        if (!messageText) return;

        if (!isGroup && !usersDB.has(senderId)) {
            usersDB.set(senderId, {
                firstSeen: Date.now(),
                name: msg.pushName || 'مستخدم',
                messages: 0
            });
            await sock.sendMessage(sender, { text: MESSAGES.WELCOME(msg.pushName) });
        }

        if (usersDB.has(senderId)) {
            const userData = usersDB.get(senderId);
            userData.messages++;
            usersDB.set(senderId, userData);
        }

        if (messageText.startsWith(CONFIG.COMMAND_PREFIX)) {
            const args = messageText.slice(CONFIG.COMMAND_PREFIX.length).trim().split(/ +/);
            const commandName = args.shift().toLowerCase();

            let command = commands.get(commandName);
            if (!command) {
                for (let [_, cmd] of commands) {
                    if (cmd.aliases && cmd.aliases.includes(commandName)) {
                        command = cmd;
                        break;
                    }
                }
            }

            if (command) {
                try {
                    botStats.commandsExecuted++;
                    console.log(`📝 أمر: ${commandName} | من: ${senderId.split('@')[0]}`);
                    await command.execute(sock, msg, args, sender, messageText);
                } catch (err) {
                    console.error(`خطأ في الأمر ${commandName}:`, err);
                    await sock.sendMessage(sender, { text: '⚠️ حدث خطأ، يرجى المحاولة لاحقاً' });
                }
            } else {
                await sock.sendMessage(sender, {
                    text: `❓ الأمر "${messageText}" غير معروف\nاستخدم ${CONFIG.COMMAND_PREFIX}help لعرض الأوامر المتاحة`
                });
            }
        }

        if (CONFIG.AUTO_REPLY) {
            const lowerText = messageText.toLowerCase();
            if (lowerText.includes('سلام') || lowerText.includes('السلام') || lowerText.includes('هلا')) {
                await sock.sendMessage(sender, { text: 'وعليكم السلام ورحمة الله وبركاتة 👋' });
            } else if (lowerText.includes('شكرا') || lowerText.includes('مشكور')) {
                await sock.sendMessage(sender, { text: 'العفو 🤍، بخدمتك دائماً!' });
            } else if (lowerText.includes('كيف حالك')) {
                await sock.sendMessage(sender, { text: 'بخير والحمدلله، كيف أقدر أساعدك؟ 😊' });
            }
        }
    } catch (err) {
        console.error('خطأ في معالجة الرسالة:', err);
    }
}

async function handleMessageDelete(sock, key) {
    if (!CONFIG.ANTI_DELETE) return;
    const deletedMsg = deletedMessages.get(key.id);
    if (deletedMsg) {
        const sender = key.remoteJid;
        const deletedText = getMessageText(deletedMsg);
        if (deletedText) {
            await sock.sendMessage(sender, {
                text: `⚠️ *تم حذف رسالة*\n\n📝 النص: ${deletedText}\n👤 المرسل: ${deletedMsg.pushName || 'مستخدم'}`,
                contextInfo: { mentionedJid: [deletedMsg.key.participant || deletedMsg.key.remoteJid] }
            });
        }
        deletedMessages.delete(key.id);
    }
}

// ========== دالة طلب رقم الهاتف من المستخدم ==========
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function askPhoneNumber() {
    return new Promise((resolve) => {
        rl.question('📱 أدخل رقم الهاتف (مع رمز الدولة، بدون + أو صفر، مثال: 967782113805): ', (answer) => {
            resolve(answer.trim());
        });
    });
}

// ========== الاتصال بـ WhatsApp باستخدام Pairing Code ==========
async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION_DIR);

    // تحديد رقم الهاتف للاقتران
    let phoneNumber = CONFIG.PAIRING_PHONE;
    if (!phoneNumber) {
        phoneNumber = await askPhoneNumber();
        if (!phoneNumber) {
            console.error('❌ لم يتم إدخال رقم الهاتف. سيتم إغلاق البوت.');
            process.exit(1);
        }
    }

    // تنظيف الرقم: إزالة أي + أو مسافات
    phoneNumber = phoneNumber.replace(/[^0-9]/g, '');
    if (!phoneNumber.startsWith('966') && !phoneNumber.startsWith('967')) {
        console.log('⚠️ تأكد من كتابة رمز الدولة بشكل صحيح (مثال: 967 للمنطقة العربية)');
    }

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,   // إيقاف QR
        logger: Pino({ level: 'silent' }),
        browser: ['SamirNet_Bot', 'Chrome', '120.0.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: true,
        patchMessageBeforeSending: (message) => {
            const requiresPatch = !!(message.buttonsMessage || message.templateMessage || message.listMessage);
            if (requiresPatch) {
                message = {
                    viewOnceMessage: {
                        message: {
                            messageContextInfo: {
                                deviceListMetadataVersion: 2,
                                deviceListMetadata: {}
                            },
                            ...message
                        }
                    }
                };
            }
            return message;
        }
    });

    // طلب كود الاقتران
    console.log(`🔑 جاري طلب كود الاقتران للرقم ${phoneNumber}...`);
    try {
        const code = await sock.requestPairingCode(phoneNumber);
        console.log(`✅ كود الاقتران الخاص بك هو: ${code}`);
        console.log(`📲 افتح واتساب على هاتفك → القائمة → الأجهزة المرتبطة → ربط جهاز → أدخل الكود`);
    } catch (err) {
        console.error('❌ فشل في طلب كود الاقتران:', err.message);
        console.log('🔄 حاول مرة أخرى أو تحقق من الرقم.');
        process.exit(1);
    }

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('⚠️ تم قطع الاتصال');
            if (shouldReconnect) {
                console.log('🔄 جاري إعادة الاتصال...');
                connectToWhatsApp();
            } else {
                console.log('❌ تم تسجيل الخروج، احذف مجلد auth وأعد التشغيل');
                process.exit(0);
            }
        } else if (connection === 'open') {
            console.log('\n✅ ========== البوت جاهز للعمل ==========');
            console.log(`🤖 الاسم: ${CONFIG.BOT_NAME}`);
            console.log(`⚡ البادئة: ${CONFIG.COMMAND_PREFIX}`);
            console.log(`📝 الأوامر: ${commands.size} أمر`);
            console.log(`👤 المطور: ${CONFIG.OWNER_NUMBER || 'غير محدد'}`);
            console.log('==========================================\n');
            if (sock.user) {
                console.log(`📱 متصل كـ: ${sock.user.name || sock.user.id}`);
            }
            rl.close(); // إغلاق readline بعد الاتصال بنجاح
        }
    });

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type === 'notify' || type === 'append') {
            for (const msg of messages) {
                await handleMessage(sock, msg);
            }
        }
    });

    sock.ev.on('messages.update', async (updates) => {
        for (const update of updates) {
            if (update.update?.messageStubParameters?.[0] === 'MESSAGE_DELETE') {
                await handleMessageDelete(sock, update.key);
            }
        }
    });

    return sock;
}

// ========== تشغيل البوت ==========
console.log(`
╔════════════════════════════════════════╗
║     🤖 بوت واتساب - Pairing Code 🤖    ║
║                                        ║
║    📚 المكتبة: Baileys                 ║
║    ⚡ الحالة: جاري التجهيز...          ║
║                                        ║
║    💡 سيُطلب منك إدخال رقم الهاتف        ║
╚════════════════════════════════════════╝
`);

connectToWhatsApp().catch(err => {
    console.error('❌ فشل تشغيل البوت:', err);
    rl.close();
});

// حفظ إحصائيات دوري
setInterval(async () => {
    try {
        await fs.writeJson('./stats.json', {
            stats: {
                messagesCount: botStats.messagesCount,
                commandsExecuted: botStats.commandsExecuted,
                mediaSaved: botStats.mediaSaved,
                usersCount: botStats.users.size,
                startTime: botStats.startTime
            },
            users: Array.from(botStats.users),
            timestamp: Date.now()
        }, { spaces: 2 });
    } catch (err) { }
}, 60000);

process.on('SIGINT', async () => {
    console.log('\n👋 جاري إيقاف البوت...');
    console.log(`📊 الإحصائيات النهائية: ${botStats.messagesCount} رسالة | ${botStats.commandsExecuted} أمر`);
    rl.close();
    process.exit(0);
});