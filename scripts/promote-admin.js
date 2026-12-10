require('dotenv').config();

const mongoose = require('mongoose');
const MongoUser = require('../models/mongoUser.model');

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error('Укажите email уже зарегистрированного пользователя: npm run admin:promote -- user@example.com');
  }
  if (!process.env.MONGO_URI) {
    throw new Error('Укажите MONGO_URI в корневом файле .env');
  }

  await mongoose.connect(process.env.MONGO_URI);
  const user = await MongoUser.findOneAndUpdate(
    { email },
    { $set: { role: 'admin', isActive: true } },
    { returnDocument: 'after' },
  ).select('email displayName role');

  if (!user) {
    throw new Error(`Аккаунт ${email} не найден. Сначала зарегистрируйте его в приложении.`);
  }

  console.log(`Пользователь ${user.displayName || user.email} (${user.email}) назначен администратором.`);
}

main()
  .catch((error) => {
    console.error('Не удалось назначить администратора:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
