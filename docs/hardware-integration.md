# Hardware integration

No hardware integration is active. The current application simulates devices in the browser and cannot send control commands.

Future device adapters may support ESP32/Raspberry Pi gateways, MQTT, HTTPS, REST and Modbus through a secured gateway. Device records need immutable identifiers, organisation/farm/zone assignment, type, units, calibration, firmware, last-seen time, quality state and credential rotation metadata. Gateways should buffer readings during connectivity loss and reject stale, malformed or out-of-range control inputs.
