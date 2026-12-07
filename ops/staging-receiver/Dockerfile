FROM gcr.io/distroless/nodejs24-debian13:nonroot-amd64@sha256:dfb1dfa6967ad1bfebb2a2a15eeff95b30a6ff5609d443e96c667f9c52a854af
WORKDIR /app
COPY --chown=65532:65532 ops/staging-receiver/server.mjs ./server.mjs
USER 65532:65532
EXPOSE 3000
ENTRYPOINT ["/nodejs/bin/node"]
CMD ["server.mjs"]
