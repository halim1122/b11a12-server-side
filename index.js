const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
dotenv.config();
const app = express()
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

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

      const result = await usersCollection.find(query).toArray();
      res.send(result);
    });

    app.get('/users/:email', async (req, res) => {
      const email = req.params.email;

      const result = await usersCollection.findOne({ email });
      res.send(result);
    })

    app.post('/users', async (req, res) => {
      const email = req.body.email;

      const userExists = await usersCollection.findOne({ email });

      if (userExists) {
        return res.status(200).send({ message: 'user already exists', inserted: false })
      }
      const user = req.body;

      const result = await usersCollection.insertOne(user);
      res.send(result);

    })

    app.patch("/users/:email", async (req, res) => {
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
      const stories = await storiesCollection.find().toArray();
      res.send(stories);
    });


    app.post("/stories", async (req, res) => {
      const story = req.body;
      const result = await storiesCollection.insertOne(story);
      res.send(result);
    });

    app.delete("/stories/:id", async (req, res) => {
      const id = req.params.id;
      const result = await storiesCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    app.patch('/stories/:id', async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;

      const result = await storiesCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.send(result);
    });
    // stories route - random 4

    app.get("/stories/random", async (req, res) => {
      const result = await storiesCollection.aggregate([{ $sample: { size: 4 } }]).toArray();
      res.send(result);
    });

    app.get("/stories/:email", async (req, res) => {
      const email = req.params.email;
      const query = { "author.email": email };
      const stories = await storiesCollection.find(query).toArray();
      res.send(stories);
    });
    //////////////

    app.get('/packages', async (req, res) => {
      const result = await packagesCollection.find().toArray();
      res.send(result);
    })

    app.post('/packages', async (req, res) => {
      const data = req.body;
      const result = await packagesCollection.insertOne(data);
      res.send(result);
    });

    app.get('/packages/:id', async (req, res) => {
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

    app.post('/applications', async (req, res) => {
      const data = req.body;
      const result = await guideCollection.insertOne(data);
      res.send(result);
    })

    app.get('/applications', async (req, res) => {
      const result = await guideCollection.find().toArray();
      res.send(result)
    })

    app.delete('/applications/:id', async (req, res) => {
      const id = req.params.id;
      const result = await guideCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    app.patch('/users/role/:email', async (req, res) => {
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


    app.post("/bookings", async (req, res) => {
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

    app.get("/bookings", async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send({ message: "Email is required" });
      }

      const query = { touristEmail: email };
      const bookings = await bookingsCollection.find(query).toArray();

      res.send(bookings);
    });

    app.get('/assigned-tours/:guideName', async (req, res) => {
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


    app.patch('/bookings/status/:id', async (req, res) => {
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

    app.delete('/bookings/:id', async (req, res) => {
      const id = req.params.id;

      try {
        const result = await bookingsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (err) {
        res.status(500).send({ message: 'Failed to delete booking', error: err.message });
      }
    });



    app.delete('/bookings/:id', async (req, res) => {
      const id = req.params.id;
      try {
        const result = await bookingsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to delete booking', error });
      }
    });

    app.get('/bookings/:id', async (req, res) => {
      const id = req.params.id;
      try {
        const result = await bookingsCollection.findOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to delete booking', error });
      }
    });

    app.post('/create-payment-intent', async (req, res) => {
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


    app.post('/payments', async (req, res) => {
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

    app.get('/payments', async (req, res) => {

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