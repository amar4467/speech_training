# Build stage
FROM node:20-alpine AS build

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json* ./
# Use npm install (ignoring optional deps if any fail, though none should)
RUN npm install

# Build the frontend
COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy the build output from the first stage to nginx's default html directory
COPY --from=build /app/dist /usr/share/nginx/html

# Expose port 80 inside the container
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]
