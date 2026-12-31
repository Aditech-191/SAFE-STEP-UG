'use strict';

const { createApp } = require('./app.js');

const { server, config } = createApp();

server.listen(config.port, config.host, () => {
  console.log(`SafeStep UG production server listening on http://${config.host}:${config.port} (${config.nodeEnv})`);
});
