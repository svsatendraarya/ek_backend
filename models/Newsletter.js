const mongoose = require('mongoose');

const newsletterSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        validate: {
            validator: function (v) {
                return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
            },
            message: props => `${props.value} is not a valid email!`
        }
    },
    name: {
        type: String,
        default: null,
    },
    status: {
        type: String,
        enum: ['Active', 'Unsubscribed'],
        default: 'Active',
    }
}, {
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.model("Newsletter", newsletterSchema);