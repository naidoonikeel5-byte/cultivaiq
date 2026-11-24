# Hardware integration

The Device Management area can register organisation-scoped device records. Simulated devices are local/demo entries; physical device registrations are marked `setup_required`. Registration does not connect to a broker, accept secrets, ingest readings, or send control commands. Live hardware integration is not active.

Future device adapters may support ESP32/Raspberry Pi gateways, MQTT, HTTPS, REST and Modbus through a secured gateway. Device registration currently records an organisation-unique identifier, display name, type, protocol, zone and setup status. Broker URLs, passwords, API keys and device secrets must be provisioned through a future secrets-safe gateway setup flow, not this form. Before ingestion is enabled, add device authentication, calibration, firmware and last-seen records, stale/malformed/out-of-range reading checks, offline buffering and read-only verification. Physical control remains disabled.
