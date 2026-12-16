export interface IndiaCity {
  city: string;
  lat: number;
  lng: number;
  sampleAddress: string;
}

export interface IndiaStateGroup {
  state: string;
  cities: IndiaCity[];
}

export const INDIA_STATES_AND_CITIES: IndiaStateGroup[] = [
  {
    state: "Tamil Nadu",
    cities: [
      { city: "Chennai", lat: 13.0827, lng: 80.2707, sampleAddress: "Plot 14, Guindy Industrial Estate, Chennai, Tamil Nadu" },
      { city: "Coimbatore", lat: 11.0168, lng: 76.9558, sampleAddress: "88 Avinashi Road, Peelamedu, Coimbatore, Tamil Nadu" },
      { city: "Madurai", lat: 9.9252, lng: 78.1198, sampleAddress: "19 Mattuthavani Ring Road, Madurai, Tamil Nadu" },
      { city: "Tiruchirappalli", lat: 10.7905, lng: 78.7047, sampleAddress: "74 Thillai Nagar Main Rd, Tiruchirappalli, Tamil Nadu" },
      { city: "Salem", lat: 11.6643, lng: 78.146, sampleAddress: "42 Five Roads Junction, Salem, Tamil Nadu" },
      { city: "Hosur", lat: 12.7409, lng: 77.8253, sampleAddress: "SIPCOT Phase II, Hosur, Tamil Nadu" },
      { city: "Vellore", lat: 12.9165, lng: 79.1325, sampleAddress: "12 Katpadi Bypass Rd, Vellore, Tamil Nadu" },
      { city: "Erode", lat: 11.341, lng: 77.7172, sampleAddress: "55 Perundurai Road, Erode, Tamil Nadu" },
      { city: "Tiruppur", lat: 11.1085, lng: 77.3411, sampleAddress: "29 Avinashi Apparel Park, Tiruppur, Tamil Nadu" },
      { city: "Thoothukudi", lat: 8.7642, lng: 78.1348, sampleAddress: "Harbour Express Corridor, Thoothukudi, Tamil Nadu" },
    ],
  },
  {
    state: "Karnataka",
    cities: [
      { city: "Bengaluru", lat: 12.9716, lng: 77.5946, sampleAddress: "Peenya Industrial Area Phase II, Bengaluru, Karnataka" },
      { city: "Mysuru", lat: 12.2958, lng: 76.6394, sampleAddress: "Hebbal Industrial Estate, Mysuru, Karnataka" },
      { city: "Mangaluru", lat: 12.9141, lng: 74.856, sampleAddress: "Baikampady Industrial Zone, Mangaluru, Karnataka" },
      { city: "Hubballi", lat: 15.3647, lng: 75.124, sampleAddress: "Gokul Road Freight Park, Hubballi, Karnataka" },
      { city: "Belagavi", lat: 15.8497, lng: 74.4977, sampleAddress: "Udyambag Industrial Area, Belagavi, Karnataka" },
    ],
  },
  {
    state: "Kerala",
    cities: [
      { city: "Kochi", lat: 9.9312, lng: 76.2673, sampleAddress: "Kalamassery Logistics Park, Kochi, Kerala" },
      { city: "Thiruvananthapuram", lat: 8.5241, lng: 76.9366, sampleAddress: "Kazhakkoottam Techno Corridor, Thiruvananthapuram, Kerala" },
      { city: "Kozhikode", lat: 11.2588, lng: 75.7804, sampleAddress: "NH-66 Bypass Freight Hub, Kozhikode, Kerala" },
      { city: "Thrissur", lat: 10.5276, lng: 76.2144, sampleAddress: "Kuttanellur Logistics Centre, Thrissur, Kerala" },
    ],
  },
  {
    state: "Telangana",
    cities: [
      { city: "Hyderabad", lat: 17.385, lng: 78.4867, sampleAddress: "Shamshabad Logistics Hub, Hyderabad, Telangana" },
      { city: "Warangal", lat: 17.9689, lng: 79.5941, sampleAddress: "Kazipet Freight Yard Road, Warangal, Telangana" },
      { city: "Nizamabad", lat: 18.6725, lng: 78.0941, sampleAddress: "NH-44 Bypass Depot, Nizamabad, Telangana" },
    ],
  },
  {
    state: "Andhra Pradesh",
    cities: [
      { city: "Visakhapatnam", lat: 17.6868, lng: 83.2185, sampleAddress: "Autonagar Gajuwaka, Visakhapatnam, Andhra Pradesh" },
      { city: "Vijayawada", lat: 16.5062, lng: 80.648, sampleAddress: "Autonagar Jawahar Yard, Vijayawada, Andhra Pradesh" },
      { city: "Tirupati", lat: 13.6288, lng: 79.4192, sampleAddress: "Renigunta Industrial Hub, Tirupati, Andhra Pradesh" },
      { city: "Guntur", lat: 16.3067, lng: 80.4365, sampleAddress: "NH-16 Freight Corridor, Guntur, Andhra Pradesh" },
    ],
  },
  {
    state: "Maharashtra",
    cities: [
      { city: "Mumbai", lat: 19.076, lng: 72.8777, sampleAddress: "Bhiwandi Logistics Park, Mumbai MMR, Maharashtra" },
      { city: "Pune", lat: 18.5204, lng: 73.8567, sampleAddress: "Chakan MIDC Phase II, Pune, Maharashtra" },
      { city: "Nagpur", lat: 21.1458, lng: 79.0882, sampleAddress: "MIHAN Freight Hub, Nagpur, Maharashtra" },
      { city: "Nashik", lat: 19.9975, lng: 73.7898, sampleAddress: "Satpur MIDC Industrial Estate, Nashik, Maharashtra" },
      { city: "Aurangabad", lat: 19.8762, lng: 75.3433, sampleAddress: "Waluj MIDC Sector 4, Aurangabad, Maharashtra" },
    ],
  },
  {
    state: "Delhi NCR",
    cities: [
      { city: "New Delhi", lat: 28.6139, lng: 77.209, sampleAddress: "Okhla Industrial Estate Phase III, New Delhi" },
      { city: "Gurugram", lat: 28.4595, lng: 77.0266, sampleAddress: "Bilaspur NH-48 Logistics Hub, Gurugram, Haryana" },
      { city: "Noida", lat: 28.5355, lng: 77.391, sampleAddress: "Sector 63 Distribution Centre, Noida, Uttar Pradesh" },
    ],
  },
  {
    state: "Gujarat",
    cities: [
      { city: "Ahmedabad", lat: 23.0225, lng: 72.5714, sampleAddress: "Changodar GIDC Logistics Park, Ahmedabad, Gujarat" },
      { city: "Surat", lat: 21.1702, lng: 72.8311, sampleAddress: "Sachin GIDC Freight Hub, Surat, Gujarat" },
      { city: "Vadodara", lat: 22.3072, lng: 73.1812, sampleAddress: "Makarpura GIDC Estate, Vadodara, Gujarat" },
      { city: "Rajkot", lat: 22.3039, lng: 70.8022, sampleAddress: "Metoda GIDC Gate 2, Rajkot, Gujarat" },
    ],
  },
  {
    state: "West Bengal",
    cities: [
      { city: "Kolkata", lat: 22.5726, lng: 88.3639, sampleAddress: "Dankuni NH-19 Freight Park, Kolkata, West Bengal" },
      { city: "Siliguri", lat: 26.7271, lng: 88.3953, sampleAddress: "Matigara Logistics Hub, Siliguri, West Bengal" },
      { city: "Durgapur", lat: 23.5204, lng: 87.3119, sampleAddress: "Banskopa Industrial Estate, Durgapur, West Bengal" },
    ],
  },
  {
    state: "Rajasthan",
    cities: [
      { city: "Jaipur", lat: 26.9124, lng: 75.7873, sampleAddress: "Vishwakarma Industrial Area, Jaipur, Rajasthan" },
      { city: "Udaipur", lat: 24.5854, lng: 73.7125, sampleAddress: "Madri Industrial Area, Udaipur, Rajasthan" },
      { city: "Jodhpur", lat: 26.2389, lng: 73.0243, sampleAddress: "Boranada Freight Zone, Jodhpur, Rajasthan" },
    ],
  },
  {
    state: "Uttar Pradesh",
    cities: [
      { city: "Lucknow", lat: 26.8467, lng: 80.9462, sampleAddress: "Transport Nagar Phase II, Lucknow, Uttar Pradesh" },
      { city: "Kanpur", lat: 26.4499, lng: 80.3319, sampleAddress: "Panki Industrial Site, Kanpur, Uttar Pradesh" },
      { city: "Varanasi", lat: 25.3176, lng: 82.9739, sampleAddress: "Mohansarai Freight Terminal, Varanasi, Uttar Pradesh" },
    ],
  },
  {
    state: "Madhya Pradesh",
    cities: [
      { city: "Indore", lat: 22.7196, lng: 75.8577, sampleAddress: "Pithampur Sector III, Indore, Madhya Pradesh" },
      { city: "Bhopal", lat: 23.2599, lng: 77.4126, sampleAddress: "Mandideep Industrial Corridor, Bhopal, Madhya Pradesh" },
    ],
  },
  {
    state: "Punjab",
    cities: [
      { city: "Ludhiana", lat: 30.901, lng: 75.8573, sampleAddress: "Focal Point Phase V, Ludhiana, Punjab" },
      { city: "Chandigarh", lat: 30.7333, lng: 76.7794, sampleAddress: "Industrial Area Phase II, Chandigarh" },
      { city: "Amritsar", lat: 31.634, lng: 74.8723, sampleAddress: "GT Road Logistics Terminal, Amritsar, Punjab" },
    ],
  },
  {
    state: "Odisha",
    cities: [
      { city: "Bhubaneswar", lat: 20.2961, lng: 85.8245, sampleAddress: "Mancheswar Industrial Estate, Bhubaneswar, Odisha" },
      { city: "Cuttack", lat: 20.4625, lng: 85.883, sampleAddress: "Jagatpur Industrial Hub, Cuttack, Odisha" },
    ],
  },
  {
    state: "Assam",
    cities: [
      { city: "Guwahati", lat: 26.1445, lng: 91.7362, sampleAddress: "Amingaon North East Logistics Park, Guwahati, Assam" },
    ],
  },
];

export function getCitiesForState(stateName: string): IndiaCity[] {
  return (
    INDIA_STATES_AND_CITIES.find((s) => s.state === stateName)?.cities ?? []
  );
}

export function findIndiaCity(
  stateName: string,
  cityName: string
): IndiaCity | undefined {
  return getCitiesForState(stateName).find((c) => c.city === cityName);
}
