const fs = require('fs');
const key = fs.readFileSync('./a11-tourist-auth-firebase-adminsdk-fbsvc-08639b657f.json', 'utf8')
const base64 = Buffer.from(key).toString('base64')