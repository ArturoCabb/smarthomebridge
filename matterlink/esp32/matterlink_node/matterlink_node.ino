/*
 * Nodo ESP32 para matterlink: un foco regulable + un sensor de temperatura.
 * No sabe nada de Matter: habla MQTT con el bridge de la Raspberry Pi.
 *
 * Librerias (Gestor de librerias de Arduino IDE):
 *   - PubSubClient (Nick O'Leary)
 *   - ArduinoJson (Benoit Blanchon) v7
 * Placa: "ESP32 Dev Module" (core esp32 de Espressif v3.x).
 *
 * Protocolo (ver matterlink/README.md):
 *   {base}/{id}/config        retained  {"type":"light","name":"..."}
 *   {base}/{id}/state         retained  {"on":true,"brightness":40} | {"temperature":21.5}
 *   {base}/{id}/availability  retained  online | offline
 *   {base}/{id}/set           <- ordenes de Apple Home
 */
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"

WiFiClient wifi;
PubSubClient mqtt(wifi);

// ---- estado del foco --------------------------------------------------------
bool lightOn = false;
int lightBrightness = 100;  // 0..100, igual que en el bridge

String topic(const char* id, const char* kind) {
  return String(BASE_TOPIC) + "/" + id + "/" + kind;
}

void applyLight() {
  // Core esp32 v3.x: analogWrite funciona con PWM de 8 bits
  int duty = lightOn ? map(lightBrightness, 0, 100, 0, 255) : 0;
  analogWrite(LIGHT_PIN, duty);
}

void publishLightState() {
  JsonDocument doc;
  doc["on"] = lightOn;
  doc["brightness"] = lightBrightness;
  String out;
  serializeJson(doc, out);
  mqtt.publish(topic(LIGHT_ID, "state").c_str(), out.c_str(), true);
}

// ---- valvula de riego -------------------------------------------------------
// El temporizador vive aqui (no en la Raspberry): si se cae el WiFi o el bridge, la valvula se cierra igual.
bool valveOpen = false;
unsigned long valveCloseAtMs = 0;       // instante (millis) en que se cierra sola
unsigned long lastValvePublish = 0;

void setValvePin(bool open) {
  digitalWrite(VALVE_PIN, (open != VALVE_ACTIVE_LOW) ? HIGH : LOW);
}

long valveRemainingSeconds() {
  if (!valveOpen) return 0;
  long ms = (long)(valveCloseAtMs - millis());
  return ms > 0 ? (ms + 999) / 1000 : 0;
}

void publishValveState() {
  JsonDocument doc;
  doc["open"] = valveOpen;
  if (valveOpen) doc["duration_s"] = valveRemainingSeconds();
  String out;
  serializeJson(doc, out);
  mqtt.publish(topic(VALVE_ID, "state").c_str(), out.c_str(), true);
  lastValvePublish = millis();
}

void openValve(long seconds) {
  // Sin duracion o por encima del tope -> se aplica el tope
  if (seconds <= 0 || seconds > VALVE_MAX_SECONDS) seconds = VALVE_MAX_SECONDS;
  valveOpen = true;
  valveCloseAtMs = millis() + (unsigned long)seconds * 1000UL;
  setValvePin(true);
  publishValveState();
}

void closeValve() {
  valveOpen = false;
  setValvePin(false);
  publishValveState();
}

void handleValveTimer() {
  if (!valveOpen) return;
  if ((long)(millis() - valveCloseAtMs) >= 0) {
    closeValve();  // el tiempo se agoto
  } else if (mqtt.connected() && millis() - lastValvePublish >= 30000) {
    publishValveState();  // mantiene actualizado el tiempo restante
  }
}

// ---- sensor -----------------------------------------------------------------
// Sustituye por tu sensor real (DS18B20, BME280, DHT22...). Por ahora simula 21-23 C.
float readTemperatureC() {
  return 22.0 + 1.0 * sin(millis() / 60000.0);
}

unsigned long lastTempPublish = 0;
const unsigned long TEMP_INTERVAL_MS = 30000;

void publishTemperature() {
  JsonDocument doc;
  doc["temperature"] = round(readTemperatureC() * 10.0) / 10.0;
  String out;
  serializeJson(doc, out);
  mqtt.publish(topic(TEMP_ID, "state").c_str(), out.c_str(), true);
}

// ---- MQTT -------------------------------------------------------------------
void onMessage(char* t, byte* payload, unsigned int len) {
  JsonDocument doc;
  if (deserializeJson(doc, payload, len)) return;  // JSON invalido: ignorar

  if (String(t) == topic(VALVE_ID, "set")) {
    if (!doc["open"].is<bool>()) return;
    if (doc["open"]) openValve(doc["duration_s"].is<long>() ? doc["duration_s"].as<long>() : 0);
    else closeValve();
    return;
  }
  if (String(t) != topic(LIGHT_ID, "set")) return;

  if (doc["on"].is<bool>()) lightOn = doc["on"];
  if (doc["brightness"].is<int>()) {
    lightBrightness = constrain((int)doc["brightness"], 1, 100);
  }
  applyLight();
  publishLightState();  // reporta el estado real de vuelta a Apple Home
}

void declareDevices() {
  mqtt.publish(topic(LIGHT_ID, "config").c_str(),
               "{\"type\":\"light\",\"name\":\"" LIGHT_NAME "\"}", true);
  mqtt.publish(topic(TEMP_ID, "config").c_str(),
               "{\"type\":\"temperature\",\"name\":\"" TEMP_NAME "\"}", true);
  mqtt.publish(topic(VALVE_ID, "config").c_str(),
               "{\"type\":\"valve\",\"name\":\"" VALVE_NAME "\"}", true);
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    handleValveTimer();  // sin red, el riego se sigue cortando a tiempo
    delay(500);
  }
}

void connectMqtt() {
  while (!mqtt.connected()) {
    String clientId = String("matterlink-") + String((uint32_t)ESP.getEfuseMac(), HEX);
    String lwt = topic(LIGHT_ID, "availability");
    bool ok = mqtt.connect(clientId.c_str(),
                           strlen(MQTT_USER) ? MQTT_USER : nullptr,
                           strlen(MQTT_USER) ? MQTT_PASSWORD : nullptr,
                           lwt.c_str(), 0, true, "offline");  // si el ESP32 se cae, el foco pasa a "offline"
    if (!ok) {
      for (int i = 0; i < 20; i++) {  // espera 2 s sin dejar de vigilar el temporizador
        handleValveTimer();
        delay(100);
      }
      continue;
    }
    mqtt.subscribe(topic(LIGHT_ID, "set").c_str());
    mqtt.subscribe(topic(VALVE_ID, "set").c_str());
    declareDevices();
    mqtt.publish(topic(LIGHT_ID, "availability").c_str(), "online", true);
    mqtt.publish(topic(TEMP_ID, "availability").c_str(), "online", true);
    mqtt.publish(topic(VALVE_ID, "availability").c_str(), "online", true);
    publishLightState();
    publishTemperature();
    publishValveState();  // tras un reinicio la valvula siempre arranca cerrada
  }
}

void setup() {
  // Lo primero: valvula cerrada antes de configurar nada mas
  digitalWrite(VALVE_PIN, VALVE_ACTIVE_LOW ? HIGH : LOW);
  pinMode(VALVE_PIN, OUTPUT);
  setValvePin(false);

  pinMode(LIGHT_PIN, OUTPUT);
  applyLight();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(512);
  mqtt.setCallback(onMessage);
}

void loop() {
  // El temporizador se revisa antes que la red: aunque WiFi/MQTT estén caídos, el riego se corta a tiempo.
  handleValveTimer();
  connectWifi();
  connectMqtt();
  mqtt.loop();

  if (millis() - lastTempPublish >= TEMP_INTERVAL_MS) {
    lastTempPublish = millis();
    publishTemperature();
  }
}
