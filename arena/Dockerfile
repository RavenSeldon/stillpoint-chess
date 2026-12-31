FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY core core
COPY server server
COPY public public
COPY scripts scripts
COPY LICENSE README.md ./
# ZIP imports can preserve 0600 on source and artwork. Keep the code owned
# by root and readable by the unprivileged service. Only /data needs writes.
RUN chmod -R a+rX core server public scripts package.json package-lock.json LICENSE README.md \
    && mkdir /data && chown node /data
USER node
ENV BIND=0.0.0.0 DATA_DIR=/data PORT=8787
VOLUME /data
EXPOSE 8787
CMD ["npm", "start"]
