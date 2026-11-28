FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .
# Ensure Tailwind CSS is compiled for production if not checked in
RUN npm install --no-save tailwindcss@3.4.17 @tailwindcss/forms@0.5.10 && npm run build:css && npm uninstall tailwindcss @tailwindcss/forms || true

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["node", "server/index.js"]
