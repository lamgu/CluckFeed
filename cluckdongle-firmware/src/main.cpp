
#include <LittleFS.h>
#include <WebServer.h>
#include <WiFi.h>


const char *ssid = "CluckFeed";
const char *password = "cluckfeed123";

WebServer server(80);

String getContentType(String filename) {
  if (filename.endsWith(".html"))
    return "text/html";
  if (filename.endsWith(".css"))
    return "text/css";
  if (filename.endsWith(".js"))
    return "application/javascript";
  if (filename.endsWith(".png"))
    return "image/png";
  if (filename.endsWith(".jpg"))
    return "image/jpeg";
  if (filename.endsWith(".svg"))
    return "image/svg+xml";
  if (filename.endsWith(".json"))
    return "application/json";
  if (filename.endsWith(".ico"))
    return "image/x-icon";
  return "text/plain";
}

void handleFile() {
  String path = server.uri();

  if (path == "/") {
    path = "/index.html";
  }

  if (LittleFS.exists(path)) {
    File file = LittleFS.open(path, "r");

    server.streamFile(file, getContentType(path));

    file.close();
  } else {
    server.send(404, "text/plain", "File not found");
  }
}

void setup() {
  Serial.begin(115200);

  if (!LittleFS.begin(false)) {
    Serial.println("LittleFS mount failed!");
    return;
  }

  WiFi.mode(WIFI_AP);
  WiFi.softAP(ssid, password);

  server.onNotFound(handleFile);
  server.begin();

  Serial.println("CluckDongle Ready");
  Serial.println(WiFi.softAPIP());
}

void loop() { server.handleClient(); }
