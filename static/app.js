function showLoading(show) {
  document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

// === GLOBAL ===
window.allResults = [];

// === CAMERA SETUP ===
const openCameraBtn = document.getElementById('openCamera');
const cameraRow = document.getElementById('cameraRow');
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const snap = document.getElementById('snap');
const cameraInput = document.getElementById('camera_image_input');
let currentStream = null;

if (openCameraBtn) {
  openCameraBtn.addEventListener('click', function () {
    cameraRow.style.display = 'flex';
    canvas.style.display = 'none';
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(stream => {
          currentStream = stream;
          video.srcObject = stream;
          video.play();
        })
        .catch(() => alert('Camera access denied or not available.'));
    } else {
      alert('Camera API not supported in this browser.');
    }
  });
}

if (snap) {
  snap.addEventListener('click', function () {
    if (!currentStream) {
      alert("Please open the camera first!");
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.style.display = 'block';

    canvas.toBlob(function (blob) {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = function () {
        cameraInput.value = reader.result;
        window.lastImageDataUrl = reader.result;
      };
    }, 'image/jpeg');
  });
}

function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
    currentStream = null;
  }
  video.srcObject = null;
  cameraRow.style.display = 'none';
}

// === MULTIPLE IMAGE UPLOAD ===
document.getElementById('uploadForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const files = this.querySelector('input[name="images"]').files;
  if (!files.length) {
    alert("Please select at least one image.");
    return;
  }
  showLoading(true);
  window.allResults = [];
  document.getElementById('resultsContainer').innerHTML = '';
  document.getElementById('bestSummaryCard').style.display = 'none';
  analyzeMultipleImages(Array.from(files));
});

function analyzeMultipleImages(files) {
  let promises = files.map(file => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = function (event) {
        const imgDataUrl = event.target.result;
        const formData = new FormData();
        formData.append('image', file);

        fetch('/analyze', { method: 'POST', body: formData })
          .then(res => res.json())
          .then(data => {
            data.imageDataUrl = imgDataUrl;
            window.allResults.push(data);
            displaySingleResult(data);
            resolve(data);
          })
          .catch(() => {
            alert(`Failed to analyze ${file.name}`);
            resolve(null);
          });
      };
      reader.readAsDataURL(file);
    });
  });

  Promise.all(promises).then(() => {
    showLoading(false);
    if (window.allResults.length > 0) {
      const best = window.allResults.reduce((best, curr) =>
        curr && (!best || curr.recommended_free_area_percent > best.recommended_free_area_percent)
          ? curr : best, null
      );
      document.getElementById('bestSummaryText').innerText =
        `✅ Best location: ${best.recommended_free_area_percent}% free area, facing ${best.suggested_orientation_dir}, tilt ${best.suggested_tilt_angle}°.`;
      document.getElementById('bestSummaryCard').style.display = 'block';
    }
  });
}

// === DISPLAY SINGLE RESULT ===
function displaySingleResult(data) {
  const resultContainer = document.createElement('div');
  resultContainer.className = 'card result';
  resultContainer.innerHTML = `
    <h2>Analysis Result</h2>
    <div class="result-content">
      <img src="${data.imageDataUrl}" class="result-img" />
      <div class="result-text">
        <p>✅ <strong>Free Area:</strong> ${data.recommended_free_area_percent}%</p>
        <p>✅ <strong>Tilt:</strong> ${data.suggested_tilt_angle}°</p>
        <p>✅ <strong>Orientation:</strong> ${data.suggested_orientation_dir} (${data.suggested_orientation_deg}°)</p>
        <p>${data.message}</p>
      </div>
    </div>
  `;
  document.getElementById('resultsContainer').appendChild(resultContainer);
}

// === CAMERA FORM ===
document.getElementById('cameraForm').addEventListener('submit', function (e) {
  e.preventDefault();
  if (!cameraInput.value) {
    alert("Please capture an image before analyzing.");
    return;
  }
  handleAnalyze(this, 'cameraAnalyzeBtn', "Analyze Captured Image", true);
});

function handleAnalyze(formElem, btnId, btnText, stopCam = false) {
  const btn = document.getElementById(btnId);
  btn.disabled = true;
  btn.innerText = "Processing...";
  showLoading(true);

  const formData = new FormData(formElem);
  fetch('/analyze', { method: 'POST', body: formData })
    .then(res => res.json())
    .then(data => {
      data.imageDataUrl = window.lastImageDataUrl;
      window.allResults.push(data);
      displaySingleResult(data);
      btn.disabled = false;
      btn.innerText = btnText;
      showLoading(false);
      if (stopCam) stopCamera();
    })
    .catch(() => {
      alert("Analysis failed. Please try again.");
      btn.disabled = false;
      btn.innerText = btnText;
      showLoading(false);
    });
}

// === AI RECOMMENDER ===
document.getElementById('aiRecommenderBtn').addEventListener('click', function () {
  const btn = this;
  btn.disabled = true;
  btn.innerText = "Generating...";
  showLoading(true);

  const best = window.allResults.reduce((best, curr) =>
    curr && (!best || curr.recommended_free_area_percent > best.recommended_free_area_percent)
      ? curr : best, null
  );

  if (!best) {
    alert("No analysis data found.");
    btn.disabled = false;
    btn.innerText = "Get AI Recommendations 🤖";
    showLoading(false);
    return;
  }

  fetch('/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      free_area: best.recommended_free_area_percent,
      tilt: best.suggested_tilt_angle,
      orientation_deg: best.suggested_orientation_deg,
      orientation_dir: best.suggested_orientation_dir
    })
  })
    .then(res => res.json())
    .then(data => {
      const cleanText = data.recommendation
        .replace(/^\*+\s?/gm, '')
        .replace(/\n\*/g, '\n')
        .replace(/\n{2,}/g, '\n')
        .trim();

      document.getElementById('aiOutput').innerText = cleanText;
      document.getElementById('aiCard').style.display = 'block';
      btn.disabled = false;
      btn.innerText = "Get AI Recommendations 🤖";
      showLoading(false);
    })
    .catch(() => {
      alert("Failed to fetch AI recommendation.");
      btn.disabled = false;
      btn.innerText = "Get AI Recommendations 🤖";
      showLoading(false);
    });
});

// === DOWNLOAD REPORT ===
document.getElementById('downloadReportBtn').addEventListener('click', function () {
  showLoading(true);
  fetch('/download-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      results: window.allResults.map(r => ({
        free_area: r.recommended_free_area_percent,
        tilt: r.suggested_tilt_angle,
        orientation_deg: r.suggested_orientation_deg,
        orientation_dir: r.suggested_orientation_dir,
        image_base64: r.imageDataUrl
      })),
      ai_summary: document.getElementById('aiOutput') ? (document.getElementById('aiOutput').innerText || 'N/A') : 'N/A'
    })
  })
    .then(response => response.blob())
    .then(blob => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = "solar_full_report.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showLoading(false);
    })
    .catch(() => {
      alert("Failed to generate report.");
      showLoading(false);
    });
});

