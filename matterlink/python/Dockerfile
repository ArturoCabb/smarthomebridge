# Ejecuta examples/demo.py (simulador de foco, lavadora y enchufe con consumo) en un contenedor.
#   docker build -t matterlink-demo python
#   docker run -d --name ml-demo -e MQTT_URL=mqtt://host.docker.internal:1883 matterlink-demo
FROM python:3.12-slim
WORKDIR /src
COPY pyproject.toml ./
COPY src ./src
COPY examples ./examples
RUN pip install --no-cache-dir .
ENV PYTHONUNBUFFERED=1
CMD ["python", "examples/demo.py"]
