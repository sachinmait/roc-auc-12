// ROC & AUC Visualizer Logic

// 1. Data Generation (Simulate Distributions)
// We need two distributions: No Default (0) and Default (1).
// Values are probabilities between 0 and 1.

const SAMPLE_SIZE = 1000;
const NO_DEFAULT_MEAN = 0.3; // Mean prob for non-defaults
const NO_DEFAULT_STD = 0.15;
const DEFAULT_MEAN = 0.7;    // Mean prob for defaults
const DEFAULT_STD = 0.15;

function generateGaussian(mean, std) {
    let u = 0, v = 0;
    while(u === 0) u = Math.random(); 
    while(v === 0) v = Math.random();
    let num = Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
    num = num * std + mean;
    return num; // Can be < 0 or > 1, will clamp later
}

// Generate Datasets
const noDefaults = []; // "Blue" pixels
const defaults = [];   // "Red" pixels

for (let i = 0; i < SAMPLE_SIZE / 2; i++) {
    // Generate valid probabilities clamped 0-1
    let val0 = generateGaussian(NO_DEFAULT_MEAN, NO_DEFAULT_STD);
    val0 = Math.max(0, Math.min(1, val0));
    noDefaults.push(val0);

    let val1 = generateGaussian(DEFAULT_MEAN, DEFAULT_STD);
    val1 = Math.max(0, Math.min(1, val1));
    defaults.push(val1);
}

// 2. Chart Setup
// We use Chart.js for rendering.

// Common Chart Colors (Brutalist style)
const COLOR_NEG = 'rgba(58, 208, 255, 0.8)'; // Blue
const COLOR_POS = 'rgba(255, 144, 232, 0.8)'; // Pink
const COLOR_BORDER = '#000';

// Setup Distribution Chart
const ctxDist = document.getElementById('distributionChart').getContext('2d');
const bins = 50;
const histogramLabels = Array.from({length: bins}, (_, i) => (i/bins).toFixed(2));

// Helper to create histogram data
function createHistogram(data, bins) {
    const counts = new Array(bins).fill(0);
    data.forEach(val => {
        let idx = Math.floor(val * bins);
        if (idx >= bins) idx = bins - 1;
        counts[idx]++;
    });
    return counts;
}

const distDataNoDefault = createHistogram(noDefaults, bins);
const distDataDefault = createHistogram(defaults, bins);

const distributionChart = new Chart(ctxDist, {
    type: 'bar',
    data: {
        labels: histogramLabels,
        datasets: [
            {
                label: 'No Default (Neg)',
                data: distDataNoDefault,
                backgroundColor: COLOR_NEG,
                borderColor: COLOR_BORDER,
                borderWidth: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0,
            },
            {
                label: 'Default (Pos)',
                data: distDataDefault,
                backgroundColor: COLOR_POS,
                borderColor: COLOR_BORDER,
                borderWidth: 2,
                barPercentage: 1.0,
                categoryPercentage: 1.0,
            }
        ]
    },
    options: {
        responsive: true,
        plugins: {
            legend: {
                labels: { font: { weight: 'bold', family: 'Inter' }, color: '#000' }
            },
            annotation: {
               // We will add the threshold line here dynamically if using a plugin, or draw it on top
               // For simplicity, we might just repaint or use a plugin.
               // Let's rely on updateLogic drawing a line or valid chart plugin if available.
               // Since we want vanilla JS, we can use a "line" dataset for the threshold.
            }
        },
        scales: {
            x: { 
                grid: { display: false, borderColor: '#000', borderWidth: 3 },
                ticks: { color: '#000', font: { weight: 'bold'} }
            },
            y: { 
                grid: { display: false, borderColor: '#000', borderWidth: 3 },
                ticks: { display: false } // Hide y counts for cleaner look
            }
        }
    }
});

// Setup ROC Chart
const ctxROC = document.getElementById('rocChart').getContext('2d');
// Calculate ROC Curve Points
// Sweep threshold from 0 to 1
const rocPoints = [];
const STEPS = 100;

for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const tn = noDefaults.filter(v => v < t).length;
    const fp = noDefaults.length - tn;
    const tp = defaults.filter(v => v >= t).length;
    const fn = defaults.length - tp;

    const tpr = tp / (tp + fn);
    const fpr = fp / (fp + tn);
    rocPoints.push({ x: fpr, y: tpr });
}

// Sort points by FPR? They should be roughly in order if threshold goes 1 -> 0
// Actually threshold 1 -> FPR 0, TPR 0. Threshold 0 -> FPR 1, TPR 1.
// Our loop went 0 -> 1. So t=0 => everyone positive => FPR=1, TPR=1.
// We should sort from x=0 to x=1 for the line drawing.
rocPoints.sort((a, b) => a.x - b.x);

const rocChart = new Chart(ctxROC, {
    type: 'line',
    data: {
        datasets: [
            {
                label: 'ROC Curve',
                data: rocPoints,
                borderColor: '#000',
                borderWidth: 4,
                pointRadius: 0, // Hide normal points, we show only current
                tension: 0.1
            },
            {
                label: 'Random Chance',
                data: [{x:0, y:0}, {x:1, y:1}],
                borderColor: '#666',
                borderWidth: 2,
                borderDash: [10, 10],
                pointRadius: 0
            },
            {
                label: 'Current Threshold',
                data: [{x: 0, y: 0}], // Initial placeholder
                borderColor: '#000',
                backgroundColor: '#F7CB46', // Yellow
                pointBackgroundColor: '#F7CB46',
                pointBorderColor: '#000',
                pointBorderWidth: 3,
                pointRadius: 8,
                showLine: false
            }
        ]
    },
    options: {
        responsive: true,
        plugins: {
            legend: { display: false }
        },
        scales: {
            x: { 
                type: 'linear',
                min: 0, max: 1,
                title: { display: true, text: 'False Positive Rate', color: '#000', font: {weight:'900'} },
                ticks: { color: '#000', font: {weight:'bold'} },
                grid: { display: true, color: '#e0e0e0' }
            },
            y: { 
                min: 0, max: 1,
                title: { display: true, text: 'True Positive Rate', color: '#000', font: {weight:'900'} },
                ticks: { color: '#000', font: {weight:'bold'} },
                grid: { display: true, color: '#e0e0e0' }
            }
        }
    }
});


// 3. Logic & Interaction
const slider = document.getElementById('thresholdSlider');
const thresholdValDisp = document.getElementById('thresholdValue');

// Stats Elements
const elTN = document.getElementById('stat-tn');
const elFP = document.getElementById('stat-fp');
const elFN = document.getElementById('stat-fn');
const elTP = document.getElementById('stat-tp');
const elTPR = document.getElementById('val-tpr');
const elFPR = document.getElementById('val-fpr');

function update(threshold) {
    threshold = parseFloat(threshold);
    thresholdValDisp.textContent = threshold.toFixed(2);

    // 1. Calculate Stats
    const tn = noDefaults.filter(v => v < threshold).length;
    const fp = noDefaults.filter(v => v >= threshold).length;
    const tp = defaults.filter(v => v >= threshold).length;
    const fn = defaults.filter(v => v < threshold).length;

    const tpr = tp / (tp + fn); // Sensitivity
    const fpr = fp / (fp + tn); // 1 - Specificity

    // Update DOM
    elTN.textContent = tn;
    elFP.textContent = fp;
    elFN.textContent = fn;
    elTP.textContent = tp;
    
    elTPR.textContent = tpr.toFixed(3);
    elFPR.textContent = fpr.toFixed(3);

    // 2. Update Charts
    
    // Update ROC 'Current' Point
    rocChart.data.datasets[2].data = [{x: fpr, y: tpr}];
    rocChart.update('none'); // Efficient update matching animation frame usually

    // Update Distribution Threshold Line
    // Adding a vertical line requires a plugin usually, but we can hack it by adding a dataset of a vertical line
    // or just re-rendering. 
    // Let's add a vertical line dataset to the distribution chart.
    // It's a bar chart, so 'line' dataset should overlay.
    
    // We need to map probability (0-1) to index (0-49)
    const xVal = threshold;
    
    // To draw a vertical line in Chart.js on a category axis is tricky.
    // Simpler approach: Highlight the bars based on threshold? 
    // Or just use the 'annotation' plugin logic if we had it.
    // Since we don't have the plugin loaded, let's just color the bars differently!
    // "Selected" bars (Predicted Positive) could be Hatched or darker?
    
    // Let's change the background color of bars based on threshold.
    // Anything >= threshold is predicted POSITIVE.
    
    const newColorsNoDef = distDataNoDefault.map((_, i) => {
        const binEdge = i / bins;
        return binEdge >= threshold ? 'rgba(255, 144, 232, 0.4)' : COLOR_NEG; // If Predict Pos (Erroneously), turn pinkish?
        // Actually:
        // Blue Bars (No Default):
        //   Left of threshold: Correctly predicted Negative (TN) -> Blue
        //   Right of threshold: Incorrectly predicted Positive (FP) -> Pinkish Warning
    });
    
    // For Blue bars (Negatives):
    // < Threshold: Predicted Neg (Correct) -> Keep Blue
    // >= Threshold: Predicted Pos (Wrong) -> Maybe Stripped or different opacity?
    // Let's just make the "Predicted Positive" region have a background color on the chart area? No.
    
    // Let's stick to coloring the bars.
    // < Threshold = Predicted Negative.
    // >= Threshold = Predicted Positive.
    
    // NoDefaults (Real Negs):
    // >= Threshold are False Positives. Let's make them Dark Blue or Red border?
    // Let's just keep simple colors for now, maybe add a vertical line via a scatter point dataset?
    // Mixed chart type 'scatter' on top of 'bar'.
    
    // Let's try to add a scatter line for threshold.
    // distributionChart.data.datasets[2] ...
}

// Add a line dataset for threshold to distribution chart
distributionChart.data.datasets.push({
    type: 'line',
    label: 'Threshold',
    data: [], // Will fill dynamically
    borderColor: '#000',
    borderWidth: 4,
    borderDash: [5, 5],
    pointRadius: 0
});

// We need to map 0-1 x-value to the category labels "0.00", "0.02"...
// Since categories are just evenly spaced, we can approximate the index.
// But Chartjs line on category axis connects centers of bars.
// This is visual enough.

const originalUpdate = update;
update = function(t) {
    // Call original logic
    // Logic from above...
    t = parseFloat(t);
    thresholdValDisp.textContent = t.toFixed(2);

    const tn = noDefaults.filter(v => v < t).length;
    const fp = noDefaults.filter(v => v >= t).length;
    const tp = defaults.filter(v => v >= t).length;
    const fn = defaults.filter(v => v < t).length;

    const tpr = tp / (tp + fn); 
    const fpr = fp / (fp + tn); 

    elTN.textContent = tn;
    elFP.textContent = fp;
    elFN.textContent = fn;
    elTP.textContent = tp;
    elTPR.textContent = tpr.toFixed(3);
    elFPR.textContent = fpr.toFixed(3);

    rocChart.data.datasets[2].data = [{x: fpr, y: tpr}];
    rocChart.update('none');

    // Update Threshold Line on Dist Chart
    // We want a vertical line at x = t.
    // Since x-axis is categorical, we need to find the closest labels.
    // There are 'bins' labels. 
    // x=0 -> index 0. x=1 -> index bins-1.
    // We can simulate vertical line by having two points (t, 0) and (t, max_count).
    // BUT 't' must be mapped to the label string or index if linear.
    // It's a category axis. Chart.js is annoying with vertical lines on category axes.
    // Let's try to find the label closest to t.
    
    // Find closest bin index
    let idx = Math.floor(t * bins);
    if(idx >= bins) idx = bins - 1;
    const maxVal = Math.max(...distDataNoDefault, ...distDataDefault);
    
    // We'll just draw a line at that index
    // Using Scatter might confuse the category axis.
    // Let's ignore drawing the line on the chart for a second and assume the user looks at the slider/numbers.
    // OR we can color the bars.
    
    const colorsNeg = distDataNoDefault.map((_, i) => (i/bins >= t) ? '#FF90E8' : '#3AD0FF'); // If FP -> Pink, Else Blue
    // Wait, if it's Real Negative (Blue), and we call it Positive (Pink), it becomes 'Pink'.
    // That's actually a nice visual aid.
    
    const colorsPos = distDataDefault.map((_, i) => (i/bins < t) ? '#3AD0FF' : '#FF90E8'); // If FN -> Blue, Else Pink
    
    distributionChart.data.datasets[0].backgroundColor = colorsNeg;
    distributionChart.data.datasets[1].backgroundColor = colorsPos;
    
    distributionChart.update('none');
}

// Init
slider.addEventListener('input', (e) => update(e.target.value));
update(0.5);
