const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
dotenv.config();
const admin = require("firebase-admin");
const app = express()
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const decodedKey = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString('utf8');

const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// custom middeware 

const verifyIdToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'unauthorized access' });
  }

  const token = authHeader.split(' ')[1];
  // console.log(token)
  if (!token) {
    return res.status(401).send({ message: 'unauthorized access' });
  }
  // console.log('token in the middelware', token)


  // verify the token
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();

  } catch (error) {
    // console.log(error)
    return res.status(401).send({ message: 'unauthorized access' });
  }


}

const uri = `${process.env.DB_URI}`
const stripe = require('stripe')(process.env.PYMENT_SECRET_KEY);
// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // await client.connect();
    const tuoristdb = client.db('TUORISTDB');
    const usersCollection = tuoristdb.collection('users');
    const storiesCollection = tuoristdb.collection('stories');
    const packagesCollection = tuoristdb.collection('packages');
    const guideCollection = tuoristdb.collection('applications');
    const bookingsCollection = tuoristdb.collection('bookings');
    const paymentsCollection = tuoristdb.collection('payments');


    // GET /users?search=halim&role=guide
   app.get('/users', async (req, res) => {
  const role = req.query.role;

  // যদি tour-guide হয়, তাহলে verifyIdToken বাদ দিয়ে সরাসরি handle
  if (role === 'tour-guide') {
    return handleUsersRequest(req, res);
  }

  // না হলে টোকেন যাচাই করে তারপর ডেটা ফেরত
  verifyIdToken(req, res, () => handleUsersRequest(req, res));
});

const handleUsersRequest = async (req, res) => {
  const search = req.query.search || "";
  const role = req.query.role;

  const query = {
    $or: [
      { displayName: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } }
    ]
  };

  if (role && role !== "all") {
    query.role = role;
  }

  try {
    const result = await usersCollection.find(query).toArray();
    res.send(result);
  } catch (error) {
    console.error("User fetch error:", error);
    res.status(500).send({ message: "Something went wrong", error });
  }
};


    app.get('/users/:email', verifyIdToken, async (req, res) => {
      const email = req.params.email;
      const result = await usersCollection.findOne({ email });
      res.send(result);
    })


    app.post('/users', async (req, res) => {
      const email = req.body.email;

      try {
        const userExists = await usersCollection.findOne({ email });

        if (userExists) {
          // ইউজার আগে থেকে আছে, সেই ডকুমেন্ট রেসপন্স করো
          return res.status(200).send({ message: 'user already exists', user: userExists, inserted: false });
        }

        // ইউজার নতুন, ইনসার্ট করো
        const user = req.body;
        const result = await usersCollection.insertOne(user);

        if (result.insertedId) {
          // নতুন ইউজার ইনসার্ট হওয়ার পর পুরো ইউজার ডেটা রিটার্ন করো (অথবা তুমি যেভাবে দরকার সেটি)
          const newUser = await usersCollection.findOne({ _id: result.insertedId });
          return res.status(201).send({ message: 'user created successfully', user: newUser, inserted: true });
        } else {
          return res.status(500).send({ message: 'Failed to create user' });
        }

      } catch (error) {
        console.error(error);
        res.status(500).send({ message: 'Internal server error' });
      }
    });


    app.patch("/users/:email", verifyIdToken, async (req, res) => {
      const email = req.params.email;
      const updatedData = req.body;

      const result = await usersCollection.updateOne(
        { email },
        { $set: updatedData }
      );

      res.send(result);
    });

    /////////////////

    app.get("/stories", async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const total = await storiesCollection.countDocuments();
      const stories = await storiesCollection.find().skip(skip).limit(limit).toArray();

      res.send({ stories, total });
    });
    // stories route - random 4
    app.get("/stories/random", async (req, res) => {
      const result = await storiesCollection.aggregate([{ $sample: { size: 4 } }]).toArray();
      res.send(result);
    });
    app.get("/stories/:email", verifyIdToken, async (req, res) => {
      const email = req.params.email;
      const query = { "author.email": email };
      const stories = await storiesCollection.find(query).toArray();
      res.send(stories);
    });

    app.post("/stories", async (req, res) => {
      const story = req.body;
      const result = await storiesCollection.insertOne(story);
      res.send(result);
    });

    app.delete("/stories/:id", verifyIdToken, async (req, res) => {
      const id = req.params.id;
      const result = await storiesCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    app.patch('/stories/:id', verifyIdToken, async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;

      const result = await storiesCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.send(result);
    });

    app.patch('/like/:storiesId', async (req, res) => {
      const id = req.params.storiesId;
      const email = req.body.email;
      const filter = { _id: new ObjectId(id) };

      const stories = await storiesCollection.findOne(filter);

      const alreadyliked = stories?.likedBy.includes(email);

      const upDateDoc = alreadyliked ? {
        $pull: {
          likedBy: email
        }
      } : {
        $addToSet: {
          likedBy: email
        }
      }

      const result = await storiesCollection.updateOne(filter, upDateDoc);

      res.send({ liked: !alreadyliked })
    })
    //////////////

    // app.get("/packages", async (req, res) => {
    //   const page = parseInt(req.query.page) || 1;
    //   const limit = parseInt(req.query.limit) || 10;
    //   const skip = (page - 1) * limit;

    //   try {
    //     const totalPackages = await packagesCollection.countDocuments();
    //     const packages = await packagesCollection.find()
    //       .skip(skip)
    //       .limit(limit).toArray();

    //     res.json({ packages, total: totalPackages });
    //   } catch (error) {
    //     res.status(500).json({ message: error.message });
    //   }
    // });

    app.get("/packages", async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const total = await packagesCollection.countDocuments();
        const packages = await packagesCollection
          .find()
          .sort({ createdAt: -1 }) // optional: sort newest first
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({
          packages,
          total,
          page,
          totalPages: Math.ceil(total / limit)
        });
      } catch (err) {
        console.error("Error fetching packages:", err);
        res.status(500).send({ message: "Server Error", error: err.message });
      }
    });

    app.post('/packages', async (req, res) => {
      const data = req.body;
      const result = await packagesCollection.insertOne(data);
      res.send(result);
    });

    app.get('/packages/:id',async (req, res) => {
      const id = req.params.id;
      const result = await packagesCollection.findOne({ _id: new ObjectId(id) });
      res.send(result);
    })

    // GET 3 random packages
    app.get("/random-packages", async (req, res) => {
      try {
        const packages = await packagesCollection.aggregate([{ $sample: { size: 3 } }]).toArray();
        res.send(packages);
      } catch (err) {
        res.status(500).send({ error: "Failed to fetch random packages" });
      }
    });
    /////////////

    app.post('/applications', verifyIdToken, async (req, res) => {
      const data = req.body;
      const result = await guideCollection.insertOne(data);
      res.send(result);
    })

    app.get('/applications', verifyIdToken, async (req, res) => {
      const result = await guideCollection.find().toArray();
      res.send(result)
    })

    app.delete('/applications/:id', verifyIdToken, async (req, res) => {
      const id = req.params.id;
      const result = await guideCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    app.patch('/users/role/:email', verifyIdToken, async (req, res) => {
      const email = req.params.email;

      if (!email) {
        return res.status(400).send({ error: 'Missing email or role' });
      }

      try {
        const result = await usersCollection.updateOne(
          { email: email },
          { $set: { role: 'tour-guide' } }
        );
        if (result.modifiedCount > 0) {
          return res.send({ message: `${email} is now an admin`, modifiedCount: result.modifiedCount });
        } else {
          return res.status(404).send({ error: 'User not found or already admin' });
        }
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: 'Server error' });
      }
    });


    app.post("/bookings", verifyIdToken, async (req, res) => {
      const booking = req.body;

      if (
        !booking.packageName ||
        !booking.touristName ||
        !booking.touristEmail ||
        !booking.tourDate ||
        !booking.guideName
      ) {
        return res.status(400).send({ message: "Missing required fields" });
      }

      booking.createdAt = new Date();

      const result = await bookingsCollection.insertOne(booking);
      res.send(result);
    });

    app.get("/bookings", verifyIdToken, async (req, res) => {
      const email = req.query.email;

      if (req.decoded.email !== email) return res.status(403).send({ message: "forbidden access" })

      if (!email) {
        return res.status(400).send({ message: "Email is required" });
      }

      const query = { touristEmail: email };
      const bookings = await bookingsCollection.find(query).toArray();

      res.send(bookings);
    });

    app.get('/assigned-tours/:guideName', verifyIdToken, async (req, res) => {
      const guideName = req.params.guideName;

      try {
        const tours = await bookingsCollection
          .find({ guideName })
          .toArray();

        res.send(tours);
      } catch (err) {
        res.status(500).send({ message: 'Failed to fetch assigned tours', error: err.message });
      }
    });


    app.patch('/bookings/status/:id', verifyIdToken, async (req, res) => {
      const id = req.params.id;
      const { status } = req.body;

      try {
        const result = await bookingsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status } }
        );

        res.send(result);
      } catch (err) {
        res.status(500).send({ message: 'Failed to update status', error: err.message });
      }
    });

    app.delete('/bookings/:id', verifyIdToken, async (req, res) => {
      const id = req.params.id;

      try {
        const result = await bookingsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (err) {
        res.status(500).send({ message: 'Failed to delete booking', error: err.message });
      }
    });



    app.delete('/bookings/:id', verifyIdToken, async (req, res) => {
      const id = req.params.id;
      try {
        const result = await bookingsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to delete booking', error });
      }
    });

    app.get('/bookings/:id', verifyIdToken, async (req, res) => {
      const id = req.params.id;
      try {
        const result = await bookingsCollection.findOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to delete booking', error });
      }
    });

    app.post('/create-payment-intent', verifyIdToken, async (req, res) => {
      const amountInCents = req.body.amountInCents;
      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: amountInCents,
          currency: 'usd',
          payment_method_types: ['card'],
        });

        res.json({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });


    app.post('/payments', verifyIdToken, async (req, res) => {
      try {
        const { bookingId, email, amount, paymentMethod, transactionId } = req.body;

        // 1. Update booking status
        const UpdateResult = await bookingsCollection.updateOne(
          { _id: new ObjectId(bookingId) },
          { $set: { status: 'in review' } });

        if (UpdateResult.modifiedCount === 0) {
          return res.status(404).send({ message: 'booking not fount or already paid' });
        }

        // 2. Save payment history
        const paymentDoc = {
          email,
          bookingId,
          amount,
          transactionId,
          paymentMethod,
          paid_at_string: new Date().toISOString(),
          paid_at: new Date(),
        };

        const paymentResult = await paymentsCollection.insertOne(paymentDoc)

        res.status(200).json({
          message: 'Payment processed successfully',
          insertedId: paymentResult.insertedId,
        });


      } catch (error) {
        res.status(500).json({ error: 'Failed to process payment' });
      }
    });

    app.get('/payments', verifyIdToken, async (req, res) => {

      try {
        const userEmail = req.query.email;

        const query = userEmail ? { email: userEmail } : {};
        const options = { sort: { paid_at: -1 } };

        const payments = await paymentsCollection.find(query, options).toArray();
        res.send(payments)

      } catch (err) {
        res.status(500).json({ error: 'Failed to load all payments' });
      }
    });


    //////////////////

    app.get("/stats/total-payment", async (req, res) => {
      const payments = await paymentsCollection.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
          },
        },
      ]).toArray();

      res.send({ total: payments[0]?.total || 0 });
    });

    app.get("/stats/total-guides", async (req, res) => {
      const count = await usersCollection.countDocuments({ role: "tour-guide" });
      res.send({ total: count });
    });

    app.get("/stats/total-packages", async (req, res) => {
      const count = await packagesCollection.estimatedDocumentCount();
      res.send({ total: count });
    });

    app.get("/stats/total-clients", async (req, res) => {
      const count = await usersCollection.countDocuments({ role: "user" });
      res.send({ total: count });
    });

    app.get("/stats/total-stories", async (req, res) => {
      const count = await storiesCollection.estimatedDocumentCount();
      res.send({ total: count });
    });


    app.get('/users/admin', async (req, res) => {
      try {
        const admin = await usersCollection.findOne({ role: 'admin' });
        if (admin) {
          res.send(admin);
        } else {
          res.status(404).send({ message: 'Admin not found' });
        }
      } catch (err) {
        res.status(500).send({ error: err.message });
      }
    });

    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})