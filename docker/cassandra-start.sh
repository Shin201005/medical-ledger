#!/usr/bin/env bash
set -euo pipefail
if [ "${CASSANDRA_ENABLE_AUTH:-false}" = "true" ]; then
  sed -i 's/^authenticator:.*/authenticator: PasswordAuthenticator/; s/^authorizer:.*/authorizer: CassandraAuthorizer/' /etc/cassandra/cassandra.yaml
fi
exec /usr/local/bin/docker-entrypoint.sh cassandra -f
