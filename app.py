from flask import Flask, request, jsonify, render_template, send_file
from ultralytics import YOLO
from datetime import datetime
from pysolar.solar import get_altitude, get_azimuth
import pytz
import cv2
import numpy as np
import os
import base64
import google.generativeai as genai
from io import BytesIO
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from flask import send_file
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from io import BytesIO
from PIL import Image
import base64

app = Flask(__name__)

# Configure Gemini API
genai.configure(api_key=os.environ.get("GEMINI_API_KEY", "YOUR_GEMINI_API_KEY"))
gemini_model = genai.GenerativeModel("gemini-2.0-flash")

# Load YOLO models
model_pole = YOLO('pole_best.pt')
model_tank = YOLO('tank_best.pt')
model_roof = YOLO('roof_best.pt')
model_tree = YOLO('tree_best.pt')

def azimuth_to_direction(azimuth):
    directions = [
        (0, "North"), (45, "Northeast"),
        (90, "East"), (135, "Southeast"),
        (180, "South"), (225, "Southwest"),
        (270, "West"), (315, "Northwest"), (360, "North")
    ]
    closest = min(directions, key=lambda x: abs(azimuth - x[0]))
    return closest[1]

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/govt_subsidy')
def govt_subsidy():
    return render_template('govt_subsidy.html')

@app.route('/analyze', methods=['POST'])
def analyze():
    if 'image' not in request.files and 'camera_image' not in request.form:
        return jsonify({'error': 'No image provided'}), 400

    os.makedirs('uploads', exist_ok=True)
    if 'image' in request.files and request.files['image']:
        file = request.files['image']
        image_path = os.path.join('uploads', file.filename)
        file.save(image_path)
    else:
        image_data = request.form['camera_image']
        _, encoded = image_data.split(',', 1)
        data = base64.b64decode(encoded)
        image_path = os.path.join('uploads', 'camera_capture.jpg')
        with open(image_path, 'wb') as f:
            f.write(data)

    img = cv2.imread(image_path)

    # Optional resize
    max_dim = 640
    h, w = img.shape[:2]
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)))
    height, width, _ = img.shape

    mask = np.zeros((height, width), dtype=np.uint8)
    obstructions = []

    # Run YOLO with confidence threshold
    CONFIDENCE_THRESHOLD = 0.5
    for model, label in [
        (model_pole, 'pole'),
        (model_tank, 'tank'),
        (model_roof, 'roof'),
        (model_tree, 'tree')
    ]:
        results = model.predict(img, verbose=False)
        for r in results:
            for box in r.boxes:
                conf = float(box.conf[0])
                if conf < CONFIDENCE_THRESHOLD:
                    continue  # skip low-confidence box
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                obstructions.append({
                    'label': label,
                    'confidence': round(conf, 3),
                    'bbox': [x1, y1, x2, y2]
                })
                cv2.rectangle(mask, (x1, y1), (x2, y2), 255, -1)

    free_zone = cv2.bitwise_not(mask)
    free_percent = (cv2.countNonZero(free_zone) / (width * height)) * 100

    # DEBUG: Save masks
    cv2.imwrite("uploads/debug_mask.png", mask)
    cv2.imwrite("uploads/debug_freezone.png", free_zone)

    # Solar position
    lat = float(request.form.get('latitude', 0))
    lon = float(request.form.get('longitude', 0))
    time_str = request.form.get('time')
    if time_str:
        time = datetime.fromisoformat(time_str).astimezone(pytz.UTC)
    else:
        time = datetime.now(pytz.UTC)

    altitude = get_altitude(lat, lon, time)
    azimuth = get_azimuth(lat, lon, time)

    suggested_orientation = round(azimuth, 2)
    orientation_dir = azimuth_to_direction(suggested_orientation)

    if altitude > 45:
        suggested_tilt = max(10, round(lat * 0.7, 1))
    else:
        suggested_tilt = round(lat, 1)

    return jsonify({
        'obstructions': obstructions,
        'recommended_free_area_percent': round(free_percent, 2),
        'sun_altitude': round(altitude, 2),
        'sun_azimuth': round(azimuth, 2),
        'suggested_tilt_angle': suggested_tilt,
        'suggested_orientation_deg': suggested_orientation,
        'suggested_orientation_dir': orientation_dir,
        'message': f'Place panels in largest shadow-free zones facing {orientation_dir} with tilt {suggested_tilt}°!'
    })

@app.route('/recommend', methods=['POST'])
def recommend():
    data = request.json
    prompt = f"""
You are an expert solar consultant. Based on this data:
- Free area: {data.get('free_area')}%
- Tilt: {data.get('tilt')} degrees
- Orientation: {data.get('orientation_dir')} ({data.get('orientation_deg')} degrees)

Provide a **concise (max 100 words)**, **clear**, **well-formatted** set of recommendations in bullet points without asterisks or extra markdown.
"""
    response = gemini_model.generate_content(prompt)
    return jsonify({'recommendation': response.text.strip()})


@app.route('/download-report', methods=['POST'])
def download_report():
    data = request.json
    results = data.get('results', [])
    ai_summary = data.get('ai_summary', 'N/A')

    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    c.setFont("Helvetica-Bold", 18)
    c.drawString(50, height - 50, "EcoVision Solar Placement Report")

    y = height - 80
    c.setFont("Helvetica", 12)

    for i, result in enumerate(results):
        if y < 150:
            c.showPage()
            y = height - 50

        c.drawString(50, y, f"Result {i+1}: Free Area {result.get('free_area')}%, Tilt {result.get('tilt')}°, Orientation {result.get('orientation_dir')} ({result.get('orientation_deg')}°)")
        y -= 20

        img_data = result.get('image_base64')
        if img_data:
            img_bytes = base64.b64decode(img_data.split(',')[1])
            img = Image.open(BytesIO(img_bytes))
            img.thumbnail((200, 150))
            img_io = BytesIO()
            img.save(img_io, format='PNG')
            img_io.seek(0)
            c.drawImage(ImageReader(img_io), 50, y - 150, width=200, height=150)
            y -= 160
        else:
            y -= 10

    # AI Summary
    if y < 150:
        c.showPage()
        y = height - 50

    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, y, "AI Recommendations Summary")
    y -= 20

    c.setFont("Helvetica", 10)
    text = c.beginText(50, y)
    for line in ai_summary.split('\n'):
        text.textLine(line.strip())
    c.drawText(text)

    c.save()
    buffer.seek(0)
    return send_file(buffer, as_attachment=True, download_name="solar_full_report.pdf", mimetype='application/pdf')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000, debug=True)
