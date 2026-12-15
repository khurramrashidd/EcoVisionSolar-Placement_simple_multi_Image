🌞 EcoVision Solar Placement App
> **New version: [SolarDost](https://github.com/khurramrashidd/SolarDost)**
> EcoVision continues as **SolarDost**, a Streamlit app by [Ibtidaa Tech](https://ibtidaatech.com) for Indian homes:
> the same four custom YOLOv8 models (now on ONNX Runtime), a real panel layout in metres, year-round shade, PVGIS
> energy, bill savings, PM Surya Ghar subsidy, payback, EMI and battery sizing, a PDF report and an MCP server, in
> English, Hindi and Urdu.
> **Try it: [solardost.streamlit.app](https://solardost.streamlit.app)** · Code: [github.com/khurramrashidd/SolarDost](https://github.com/khurramrashidd/SolarDost)
>
> This repository keeps the multi-image Flask version below. New features go into SolarDost.
EcoVision is an AI-powered web app that helps users identify the best locations on their rooftops to install solar panels. It uses computer vision and solar algorithms to recommend optimal panel placement, orientation, and tilt.
🚀 Features
📤 Upload rooftop image or 📸 capture using camera
🧠 AI object detection (YOLO) to identify obstructions (poles, tanks, trees)
🌞 Computes sun position (azimuth + altitude) using PySolar
📐 Suggests:
Shadow-free areas for panel placement
Optimal tilt angle
Recommended orientation based on sun’s position
⚡ Govt solar subsidy info with interactive dropdown (all Indian states + UTs)
🤖 AI recommendations for creative solar utilization (via Gemini API)
🛠 Tech Stack
Backend: Flask + Python
AI: YOLOv8 for object detection
Solar computation: PySolar
Frontend: HTML, CSS, JavaScript
AI Assistant: Google Gemini API
