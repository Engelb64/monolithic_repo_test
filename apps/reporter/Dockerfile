FROM node:lts-alpine
RUN mkdir -p /opt/app
WORKDIR /opt/app
COPY dist/index.js .
EXPOSE 8080
CMD [ "node", "index.js"]