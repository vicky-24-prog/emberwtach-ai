FROM python:3.11-slim
WORKDIR /opt/app
ENV MPLBACKEND=Agg NO_ALBUMENTATIONS_UPDATE=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements.txt
COPY backend/app backend/app
COPY ml ml
CMD ["python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000"]
