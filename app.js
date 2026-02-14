// ==========================================
// 1. AI CONFIGURATION & LABELS
// ==========================================
// ⚠️ Must match labels.txt alphabetic order exactly
const LABELS = [
    "Garbage",
    "Potato_Early_Blight",
    "Potato_Healthy",
    "Rice_Blast",
    "Rice_Healthy",
    "Rice_Tungro",
    "Tomato_Bacterial_Spot",
    "Tomato_Early_Blight",
    "Tomato_Healthy"
];

// Global variable to hold the loaded model
let model = null;

// ==========================================
// 2. LOAD THE AI MODEL
// ==========================================
async function loadModel() {
    try {
        console.log("Loading AI Model...");
        // Ensure the 'custom_model' folder exists in your project
        model = await tf.loadGraphModel('./custom_model/model.json');
        console.log("✅ Model loaded successfully!");
    } catch (error) {
        console.error("Model Load Error:", error);
        alert("Error: Could not load AI model. Make sure you are using Live Server and the 'custom_model' folder exists.");
    }
}

// Start loading the model as soon as the app starts
loadModel();

// ==========================================
// 3. ANALYZE IMAGE (THE BRAIN)
// ==========================================
async function analyzeImage(imageElement) {
    if (!model) {
        alert("⚠️ Model is still loading... please wait 2 seconds and try again.");
        return;
    }

    try {
        showModal("Analyzing...", "AI is processing...", "Scanning leaf patterns...");

        const tensor = tf.tidy(() => {
            return tf.browser.fromPixels(imageElement, 3)
                .resizeNearestNeighbor([224, 224])
                .toFloat()
                .expandDims();
        });

        const predictions = await model.executeAsync(tensor);
        const data = await predictions.data();

        const maxConfidence = Math.max(...data);
        const maxIndex = data.indexOf(maxConfidence);

        // Build disease name + confidence score
        const diseaseName = LABELS[maxIndex].replace(/_/g, " ");
        const confidenceScore = (maxConfidence * 100).toFixed(1); // percentage string
        const confidenceValue = maxConfidence * 100; // numeric for comparison

        // Decide whether to fallback to Azure
        if (confidenceValue < 80) {
            if (navigator.onLine) {
                console.log("🔁 Confidence below 80%. Sending to Azure...");
                sendToAzure(imageElement, diseaseName, confidenceScore); // pass context
            } else {
                updateModalResult(
                    diseaseName,
                    confidenceScore,
                    "ℹ️ We have low confidence in this prediction. Please connect to the internet to get the best results."
                );
            }
        } else {
            updateModalResult(diseaseName, confidenceScore);
        }

        tensor.dispose();
        predictions.dispose();

    } catch (error) {
        console.error("AI Error:", error);
        closeModal();
        alert("⚠️ Model is unable to predict. Please turn on the internet for Azure assistance.");
    }
}

async function sendToAzure(imageElement, localDisease, localConfidence) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = imageElement.width;
        canvas.height = imageElement.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imageElement, 0, 0);
        const base64Image = canvas.toDataURL('image/jpeg');
        const blob = await (await fetch(base64Image)).blob();

        const response = await fetch(
            "https://cropguard-rgssd.cognitiveservices.azure.com/vision/v3.2/analyze?visualFeatures=Description,Tags",
            {
                method: "POST",
                headers: {
                    "Ocp-Apim-Subscription-Key": "YOUR_KEY_HERE",
                    "Content-Type": "application/octet-stream"
                },
                body: blob
            }
        );

        const result = await response.json();
        console.log("Azure result:", result);

        let azureDiagnosis = result.description?.captions[0]?.text;
        if (!azureDiagnosis || azureDiagnosis.trim() === "") {
            const tagList = result.tags?.map(tag => tag.name).filter(Boolean);
            azureDiagnosis = tagList && tagList.length > 0
                ? `Detected tags: ${tagList.join(", ")}`
                : "Unknown leaf";
        }

        const confidenceNote = `ℹ️ Local model suggested "${localDisease}" at ${localConfidence}% confidence, but confidence was low. Azure Vision assisted with this diagnosis.`;

        updateModalResult(azureDiagnosis, localConfidence, confidenceNote);

    } catch (error) {
        console.error("Azure API Error:", error);
        closeModal();
        alert("❌ Azure API failed. Please try again.");
    }
}

// ==========================================
// 4. UI HELPER FUNCTIONS & DOCTOR LOGIC
// ==========================================

// 🩺 THE DOCTOR'S DATABASE
const CURES = {
    "Tomato_Early_Blight": "Treatment: Spray with Copper fungicides or Mancozeb. Prune lower leaves to improve air circulation.",
    "Tomato_Bacterial_Spot": "Treatment: Remove infected plants immediately. Avoid overhead watering. Apply copper-based bactericides.",
    "Tomato_Healthy": "Status: Perfect! Keep soil moist but not waterlogged. Monitor for pests weekly.",
    "Potato_Early_Blight": "Treatment: Apply fungicides like Chlorothalonil. Rotate crops next season. Avoid wetting leaves when watering.",
    "Potato_Healthy": "Status: Healthy crop. Ensure potatoes are well-covered with soil to prevent greening.",
    "Rice_Blast": "Treatment: Use Tricyclazole or Isoprothiolane. Avoid excessive Nitrogen fertilizer.",
    "Rice_Tungro": "Treatment: This is viral. Control Green Leafhoppers (vectors) using insecticides like Imidacloprid.",
    "Rice_Healthy": "Status: Great condition. Maintain proper water levels in the paddy.",
    "Garbage": "Error: Please scan a valid leaf. Try to keep the background simple."
};

function showModal(title, conf, desc) {
    const modal = document.getElementById('result-modal');
    if(modal) {
        document.getElementById('result-title').innerText = title;
        document.getElementById('result-confidence').innerText = conf;
        document.getElementById('result-desc').innerText = desc;
        modal.classList.remove('hidden');
    }
}

function updateModalResult(disease, confidence, customAdvice = null) {
    document.getElementById('result-title').innerText = disease;

    // 🧠 Smart confidence display
    if (typeof confidence === "number") {
        document.getElementById('result-confidence').innerText = confidence + "% Confidence";
    } else {
        document.getElementById('result-confidence').innerText = confidence;
    }

    // 🩺 Advice logic
    let advice = "";
    if (customAdvice) {
        advice += customAdvice + "\n\n"; // show advisory note first
    }

    if (disease.includes("Tomato") && disease.includes("Blight")) advice += CURES["Tomato_Early_Blight"];
    else if (disease.includes("Tomato") && disease.includes("Spot")) advice += CURES["Tomato_Bacterial_Spot"];
    else if (disease.includes("Tomato") && disease.includes("Healthy")) advice += CURES["Tomato_Healthy"];

    else if (disease.includes("Potato") && disease.includes("Blight")) advice += CURES["Potato_Early_Blight"];
    else if (disease.includes("Potato") && disease.includes("Healthy")) advice += CURES["Potato_Healthy"];

    else if (disease.includes("Rice") && disease.includes("Blast")) advice += CURES["Rice_Blast"];
    else if (disease.includes("Rice") && disease.includes("Tungro")) advice += CURES["Rice_Tungro"];
    else if (disease.includes("Rice") && disease.includes("Healthy")) advice += CURES["Rice_Healthy"];

    else if (disease.includes("Garbage")) advice += CURES["Garbage"];
    else if (!customAdvice) advice += "⚠️ Please ensure you are scanning a clear photo of a crop leaf.";

    document.getElementById('result-desc').innerText = advice.trim();
}

function closeModal() {
    const modal = document.getElementById('result-modal');
    if(modal) modal.classList.add('hidden');
}

// ==========================================
// 5. APP NAVIGATION & CAMERA LOGIC
// ==========================================

function switchTab(tabId) {
    // Hide all views
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    // Show selected view
    document.getElementById('view-' + tabId).classList.add('active');

    // Update Bottom Nav Icons
    document.querySelectorAll('.nav-item').forEach(el => {
        el.classList.remove('text-brand-green');
        el.classList.add('text-gray-400');
        const span = el.querySelector('span');
        if(span) {
            span.classList.remove('font-bold');
            span.classList.add('font-medium');
        }
    });

    const activeNav = document.getElementById('nav-' + tabId);
    if(activeNav) {
        activeNav.classList.remove('text-gray-400');
        activeNav.classList.add('text-brand-green');
        const activeSpan = activeNav.querySelector('span');
        if(activeSpan) {
            activeSpan.classList.add('font-bold');
            activeSpan.classList.remove('font-medium');
        }
    }
    
    // Update Header Title
    const titles = {'home': 'CropGuard', 'stats': 'Statistics', 'guide': 'Guide', 'profile': 'Profile'};
    const titleEl = document.getElementById('header-title');
    if(titleEl) titleEl.innerText = titles[tabId] || 'CropGuard';
}

function triggerCamera() {
    const input = document.getElementById('cameraInput');
    if(input) input.click();
}

// ==========================================
// 6. INITIALIZATION LISTENERS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const cameraInput = document.getElementById('cameraInput');
    
    if (cameraInput) {
        cameraInput.addEventListener('change', (e) => {
            if(e.target.files.length > 0) {
                // Get the file
                const file = e.target.files[0];
                const reader = new FileReader();

                // When file is read, send it to the AI
                reader.onload = function(event) {
                    const img = new Image();
                    img.src = event.target.result;
                    img.onload = () => {
                        // THIS IS THE CRITICAL CONNECTION
                        analyzeImage(img); 
                    };
                };
                
                reader.readAsDataURL(file);
            }
        });
    }
});

// Service Worker (Keep this for PWA)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('SW Registered!', reg))
            .catch(err => console.log('SW Failed:', err));
    });
}
// ==========================================
// 7. PWA SERVICE WORKER (Re-enabled)
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('✅ Service Worker Registered!', reg))
            .catch(err => console.log('❌ SW Registration Failed:', err));
    });
}