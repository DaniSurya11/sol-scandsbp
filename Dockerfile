FROM node:20-alpine

WORKDIR /app

# Salin dependensi
COPY package*.json ./
RUN npm install

# Salin seluruh kode
COPY . .

# Build TypeScript
RUN npm run build

# Port standar Hugging Face Spaces adalah 7860
EXPOSE 7860
ENV PORT=7860

# Jalankan scanner + web dashboard
CMD ["npm", "start"]
